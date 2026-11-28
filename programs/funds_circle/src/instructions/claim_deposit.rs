use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{
    constants::*,
    error::CircleError,
    state::{Circle, CircleStatus, Member},
};

#[derive(Accounts)]
pub struct ClaimDeposit<'info> {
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

pub fn handle_claim_deposit(ctx: Context<ClaimDeposit>) -> Result<()> {
    let circle = &ctx.accounts.circle;
    require!(circle.status == CircleStatus::Completed, CircleError::NotCompleted);
    let amount = ctx.accounts.member.deposit_left;
    require!(amount > 0, CircleError::NothingToClaim);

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
        amount,
    )?;

    ctx.accounts.member.deposit_left = 0;
    Ok(())
}
