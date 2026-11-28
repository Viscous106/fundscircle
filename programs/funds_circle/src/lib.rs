pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("7HYXLtECnU5YvpWzgevR3DVaq7Wbjd1gG5SbR1nf5fod");

#[program]
pub mod funds_circle {
    use super::*;

    pub fn create_circle(
        ctx: Context<CreateCircle>,
        circle_id: u64,
        contribution: u64,
        deposit: u64,
        max_members: u8,
        round_secs: i64,
    ) -> Result<()> {
        crate::instructions::create_circle::handle_create_circle(
            ctx,
            circle_id,
            contribution,
            deposit,
            max_members,
            round_secs,
        )
    }

    pub fn join_circle(ctx: Context<JoinCircle>) -> Result<()> {
        crate::instructions::join_circle::handle_join_circle(ctx)
    }

    pub fn leave_circle(ctx: Context<LeaveCircle>) -> Result<()> {
        crate::instructions::leave_circle::handle_leave_circle(ctx)
    }

    pub fn contribute(ctx: Context<Contribute>) -> Result<()> {
        crate::instructions::contribute::handle_contribute(ctx)
    }

    pub fn payout(ctx: Context<Payout>) -> Result<()> {
        crate::instructions::payout::handle_payout(ctx)
    }

    pub fn claim_deposit(ctx: Context<ClaimDeposit>) -> Result<()> {
        crate::instructions::claim_deposit::handle_claim_deposit(ctx)
    }
}
