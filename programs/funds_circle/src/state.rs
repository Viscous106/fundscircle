use anchor_lang::prelude::*;

use crate::{constants::MEMBER_SEED, error::CircleError};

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

/// Load a `Member` that was passed as a remaining account, proving it is a genuine member PDA of
/// `circle`: writable, owned by this program, right discriminator, right circle, and its address
/// re-derives from its own wallet and bump.
pub fn load_member(info: &AccountInfo, circle: &Pubkey) -> Result<Member> {
    require!(info.is_writable, CircleError::InvalidMembers);
    require_keys_eq!(*info.owner, crate::ID, CircleError::InvalidMembers);
    let member = {
        let data = info.try_borrow_data()?;
        Member::try_deserialize(&mut &data[..]).map_err(|_| error!(CircleError::InvalidMembers))?
    };
    require_keys_eq!(member.circle, *circle, CircleError::InvalidMembers);
    let expected = Pubkey::create_program_address(
        &[MEMBER_SEED, circle.as_ref(), member.wallet.as_ref(), &[member.bump]],
        &crate::ID,
    )
    .map_err(|_| error!(CircleError::InvalidMembers))?;
    require_keys_eq!(info.key(), expected, CircleError::InvalidMembers);
    Ok(member)
}

/// Write a `Member` (discriminator + data) back into the account it was loaded from.
pub fn store_member(info: &AccountInfo, member: &Member) -> Result<()> {
    let mut data = info.try_borrow_mut_data()?;
    let mut dst: &mut [u8] = &mut data[..];
    member.try_serialize(&mut dst)?;
    Ok(())
}
