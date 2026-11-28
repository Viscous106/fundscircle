use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{
    constants::*,
    error::CircleError,
    state::{load_member, store_member, Circle, CircleStatus, Member},
};

#[derive(Accounts)]
pub struct LeaveCircle<'info> {
    #[account(mut)]
    pub wallet: Signer<'info>,
    #[account(
        mut,
        seeds = [CIRCLE_SEED, circle.creator.as_ref(), &circle.circle_id.to_le_bytes()],
        bump = circle.bump
    )]
    pub circle: Account<'info, Circle>,
    #[account(
        mut,
        close = wallet,
        seeds = [MEMBER_SEED, circle.key().as_ref(), wallet.key().as_ref()],
        bump = member.bump
    )]
    pub member: Account<'info, Member>,
    #[account(mut, seeds = [VAULT_SEED, circle.key().as_ref()], bump)]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::authority = wallet,
        constraint = member_token.mint == circle.mint @ CircleError::WrongMint
    )]
    pub member_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

pub fn handle_leave_circle(ctx: Context<LeaveCircle>) -> Result<()> {
    let circle = &ctx.accounts.circle;
    require!(circle.status == CircleStatus::Open, CircleError::CircleNotOpen);

    // Indexes must stay dense (payout order = index). Anyone may leave an Open circle, so a member
    // is never stuck behind a stranger; if they are not the newest, the newest member (passed as
    // the single remaining account) is moved into the freed slot.
    let last_index = circle
        .member_count
        .checked_sub(1)
        .ok_or(CircleError::MathOverflow)?;
    let leaving_index = ctx.accounts.member.index;
    if leaving_index != last_index {
        require!(ctx.remaining_accounts.len() == 1, CircleError::InvalidMembers);
        let info = &ctx.remaining_accounts[0];
        let mut last = load_member(info, &circle.key())?;
        require!(last.index == last_index, CircleError::InvalidMembers);
        last.index = leaving_index;
        store_member(info, &last)?;
    }

    let refund = ctx.accounts.member.deposit_left;
    let creator = circle.creator;
    let id_bytes = circle.circle_id.to_le_bytes();
    let bump = [circle.bump];
    let signer_seeds: &[&[u8]] = &[CIRCLE_SEED, creator.as_ref(), &id_bytes, &bump];

    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.member_token.to_account_info(),
                authority: ctx.accounts.circle.to_account_info(),
            },
            &[signer_seeds],
        ),
        refund,
    )?;

    let circle = &mut ctx.accounts.circle;
    circle.member_count = circle
        .member_count
        .checked_sub(1)
        .ok_or(CircleError::MathOverflow)?;
    Ok(())
}
