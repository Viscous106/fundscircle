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

/// 90 days. Bounds `round_secs` so a circle can never be given a deadline that
/// overflows or that no participant could ever wait out.
#[constant]
pub const MAX_ROUND_SECS: i64 = 90 * 24 * 60 * 60;
