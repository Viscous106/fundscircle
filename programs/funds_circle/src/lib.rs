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
}
