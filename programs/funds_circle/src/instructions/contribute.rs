use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{
    constants::*,
    error::CircleError,
    state::{Circle, CircleStatus, Member},
};

#[derive(Accounts)]
pub struct Contribute<'info> {
    pub wallet: Signer<'info>,
    #[account(
        seeds = [CIRCLE_SEED, circle.creator.as_ref(), &circle.circle_id.to_le_bytes()],
        bump = circle.bump
    )]
    pub circle: Account<'info, Circle>,
    #[account(
        mut,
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

pub fn handle_contribute(ctx: Context<Contribute>) -> Result<()> {
    let circle = &ctx.accounts.circle;
    require!(circle.status == CircleStatus::Active, CircleError::NotActive);
    let bit = 1u8
        .checked_shl(circle.current_round as u32)
        .ok_or(CircleError::MathOverflow)?;
    require!(ctx.accounts.member.paid_mask & bit == 0, CircleError::AlreadyPaid);
    let contribution = circle.contribution;

    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.member_token.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.wallet.to_account_info(),
            },
        ),
        contribution,
    )?;

    ctx.accounts.member.paid_mask |= bit;
    Ok(())
}
