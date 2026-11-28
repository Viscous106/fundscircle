use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum CircleStatus {
    Open,
    Active,
    Completed,
}

#[account]
#[derive(InitSpace)]
pub struct Circle {
    pub creator: Pubkey,
    pub mint: Pubkey,
    pub circle_id: u64,
    pub contribution: u64,
    pub deposit: u64,
    pub max_members: u8,
    pub member_count: u8,
    pub round_secs: i64,
    pub current_round: u8,
    pub round_start: i64,
    pub status: CircleStatus,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Member {
    pub circle: Pubkey,
    pub wallet: Pubkey,
    pub index: u8,
    pub paid_mask: u8,
    pub deposit_left: u64,
    pub bump: u8,
}
