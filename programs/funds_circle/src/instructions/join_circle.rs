use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::{
    constants::*,
    error::CircleError,
    state::{Circle, CircleStatus, Member},
};

#[derive(Accounts)]
pub struct JoinCircle<'info> {
    #[account(mut)]
    pub wallet: Signer<'info>,
    #[account(
        mut,
        seeds = [CIRCLE_SEED, circle.creator.as_ref(), &circle.circle_id.to_le_bytes()],
        bump = circle.bump
    )]
    pub circle: Account<'info, Circle>,
    #[account(
        init,
        payer = wallet,
        space = 8 + Member::INIT_SPACE,
        seeds = [MEMBER_SEED, circle.key().as_ref(), wallet.key().as_ref()],
        bump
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
    pub system_program: Program<'info, System>,
}

pub fn handle_join_circle(ctx: Context<JoinCircle>) -> Result<()> {
    let circle = &ctx.accounts.circle;
    require!(circle.status == CircleStatus::Open, CircleError::CircleNotOpen);
    require!(circle.member_count < circle.max_members, CircleError::CircleFull);
    let deposit = circle.deposit;
    let index = circle.member_count;

    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.member_token.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.wallet.to_account_info(),
            },
        ),
        deposit,
    )?;

    let member = &mut ctx.accounts.member;
    member.circle = ctx.accounts.circle.key();
    member.wallet = ctx.accounts.wallet.key();
    member.index = index;
    member.paid_mask = 0;
    member.deposit_left = deposit;
    member.bump = ctx.bumps.member;

    let circle = &mut ctx.accounts.circle;
    circle.member_count = circle
        .member_count
        .checked_add(1)
        .ok_or(CircleError::MathOverflow)?;
    if circle.member_count == circle.max_members {
        circle.status = CircleStatus::Active;
        circle.round_start = Clock::get()?.unix_timestamp;
    }
    Ok(())
}
