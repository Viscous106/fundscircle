use anchor_lang::prelude::*;

#[constant]
pub const CIRCLE_SEED: &[u8] = b"circle";

#[constant]
pub const VAULT_SEED: &[u8] = b"vault";

#[constant]
pub const MEMBER_SEED: &[u8] = b"member";

#[constant]
pub const MIN_MEMBERS: u8 = 2;

#[constant]
pub const MAX_MEMBERS: u8 = 6;

#[constant]
pub const MIN_ROUND_SECS: i64 = 30;
