use anchor_lang::prelude::*;

#[error_code]
pub enum CircleError {
    #[msg("Invalid circle parameters")]
    InvalidParams,
    #[msg("Circle is not open for joining")]
    CircleNotOpen,
    #[msg("Circle is already full")]
    CircleFull,
    #[msg("Circle is not active")]
    NotActive,
    #[msg("Already contributed this round")]
    AlreadyPaid,
    #[msg("Round is not over yet")]
    RoundNotOver,
    #[msg("Token account is not the scheduled recipient's")]
    WrongRecipient,
    #[msg("Token account has the wrong mint")]
    WrongMint,
    #[msg("Circle is not completed")]
    NotCompleted,
    #[msg("Nothing to claim")]
    NothingToClaim,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Not allowed")]
    Unauthorized,
    #[msg("Member accounts must be every member of the circle exactly once")]
    InvalidMembers,
}
