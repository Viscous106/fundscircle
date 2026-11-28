use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{
    constants::*,
    error::CircleError,
    state::{load_member, store_member, Circle, CircleStatus, Member},
};

/// `remaining_accounts` must be every `Member` PDA of the circle (writable), each exactly once.
#[derive(Accounts)]
pub struct Payout<'info> {
    pub payer: Signer<'info>,
    #[account(
        mut,
        seeds = [CIRCLE_SEED, circle.creator.as_ref(), &circle.circle_id.to_le_bytes()],
        bump = circle.bump
    )]
    pub circle: Account<'info, Circle>,
    #[account(mut, seeds = [VAULT_SEED, circle.key().as_ref()], bump)]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        constraint = recipient_token.mint == circle.mint @ CircleError::WrongMint
    )]
    pub recipient_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_payout(ctx: Context<Payout>) -> Result<()> {
    let circle_key = ctx.accounts.circle.key();
    let circle = &ctx.accounts.circle;
    require!(circle.status == CircleStatus::Active, CircleError::NotActive);

    let n = circle.max_members as usize;
    require!(ctx.remaining_accounts.len() == n, CircleError::InvalidMembers);
    let round = circle.current_round;
    let contribution = circle.contribution;
    let bit = 1u8
        .checked_shl(round as u32)
        .ok_or(CircleError::MathOverflow)?;

    // Load and validate every member: genuine PDA of this circle, each index exactly once.
    // (A caller must not be able to omit or repeat a defaulter to dodge the deposit cover.)
    let mut seen = 0u8;
    let mut all_paid = true;
    let mut recipient_wallet: Option<Pubkey> = None;
    let mut members: Vec<Member> = Vec::with_capacity(n);
    for info in ctx.remaining_accounts.iter() {
        let member = load_member(info, &circle_key)?;
        require!((member.index as usize) < n, CircleError::InvalidMembers);
        let index_bit = 1u8 << member.index;
        require!(seen & index_bit == 0, CircleError::InvalidMembers);
        seen |= index_bit;

        if member.paid_mask & bit == 0 {
            all_paid = false;
        }
        if member.index == round {
            recipient_wallet = Some(member.wallet);
        }
        members.push(member);
    }

    let now = Clock::get()?.unix_timestamp;
    let deadline = circle
        .round_start
        .checked_add(circle.round_secs)
        .ok_or(CircleError::MathOverflow)?;
    require!(all_paid || now >= deadline, CircleError::RoundNotOver);

    let recipient_wallet = recipient_wallet.ok_or(CircleError::InvalidMembers)?;
    require_keys_eq!(
        ctx.accounts.recipient_token.owner,
        recipient_wallet,
        CircleError::WrongRecipient
    );

    // Pot = every member's share: paid in this round, or covered (as far as possible) by their deposit.
    // A recipient who has not paid is not charged for their own share: it is simply absent from
    // their pot. (Taking it from their deposit and paying it straight back would burn their cover.)
    let mut pot: u64 = 0;
    for member in members.iter_mut() {
        let share = if member.paid_mask & bit != 0 {
            contribution
        } else if member.index == round {
            0
        } else {
            let covered = contribution.min(member.deposit_left);
            member.deposit_left -= covered; // covered <= deposit_left
            covered
        };
        pot = pot.checked_add(share).ok_or(CircleError::MathOverflow)?;
    }

    for (info, member) in ctx.remaining_accounts.iter().zip(members.iter()) {
        store_member(info, member)?;
    }

    let creator = circle.creator;
    let id_bytes = circle.circle_id.to_le_bytes();
    let bump = [circle.bump];
    let signer_seeds: &[&[u8]] = &[CIRCLE_SEED, creator.as_ref(), &id_bytes, &bump];
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.recipient_token.to_account_info(),
                authority: ctx.accounts.circle.to_account_info(),
            },
            &[signer_seeds],
        ),
        pot,
    )?;

    let circle = &mut ctx.accounts.circle;
    circle.current_round = circle
        .current_round
        .checked_add(1)
        .ok_or(CircleError::MathOverflow)?;
    circle.round_start = now;
    if circle.current_round == circle.max_members {
        circle.status = CircleStatus::Completed;
    }
    Ok(())
}
