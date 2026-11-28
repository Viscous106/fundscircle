use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::{
    constants::*,
    error::CircleError,
    state::{Circle, CircleStatus},
};

#[derive(Accounts)]
#[instruction(circle_id: u64)]
pub struct CreateCircle<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = creator,
        space = 8 + Circle::INIT_SPACE,
        seeds = [CIRCLE_SEED, creator.key().as_ref(), &circle_id.to_le_bytes()],
        bump
    )]
    pub circle: Account<'info, Circle>,
    #[account(
        init,
        payer = creator,
        seeds = [VAULT_SEED, circle.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = circle
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_circle(
    ctx: Context<CreateCircle>,
    circle_id: u64,
    contribution: u64,
    deposit: u64,
    max_members: u8,
    round_secs: i64,
) -> Result<()> {
    require!(
        contribution > 0
            && deposit >= contribution
            && (MIN_MEMBERS..=MAX_MEMBERS).contains(&max_members)
            && (MIN_ROUND_SECS..=MAX_ROUND_SECS).contains(&round_secs),
        CircleError::InvalidParams
    );
    // The full pot (contribution x members) must fit in a u64.
    contribution
        .checked_mul(max_members as u64)
        .ok_or(CircleError::MathOverflow)?;

    let circle = &mut ctx.accounts.circle;
    circle.creator = ctx.accounts.creator.key();
    circle.mint = ctx.accounts.mint.key();
    circle.circle_id = circle_id;
    circle.contribution = contribution;
    circle.deposit = deposit;
    circle.max_members = max_members;
    circle.member_count = 0;
    circle.round_secs = round_secs;
    circle.current_round = 0;
    circle.round_start = 0;
    circle.status = CircleStatus::Open;
    circle.bump = ctx.bumps.circle;
    Ok(())
}
