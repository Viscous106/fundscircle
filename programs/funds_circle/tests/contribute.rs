mod common;

use {
    common::*,
    funds_circle::error::CircleError,
    solana_signer::Signer,
};

const WALLET_TOKENS: u64 = 1_000_000_000;

/// An Active two-member circle (round 0) with both members joined.
fn active_pair(env: &mut Env) -> (anchor_lang::prelude::Pubkey, Player, Player) {
    let circle = env.open_circle(2);
    let a = env.player(WALLET_TOKENS);
    let b = env.player(WALLET_TOKENS);
    env.join(&circle, &a).unwrap();
    env.join(&circle, &b).unwrap();
    (circle, a, b)
}

#[test]
fn contribute_transfers_exactly_the_contribution_and_sets_the_round_bit() {
    let mut env = Env::new();
    let (circle, a, _b) = active_pair(&mut env);
    let before = env.token_balance(&a.token);

    let res = env.contribute(&circle, &a);
    assert!(res.is_ok(), "contribute failed: {:?}", res.err());

    assert_eq!(env.token_balance(&a.token), before - CONTRIBUTION);
    assert_eq!(env.token_balance(&vault_pda(&circle)), 2 * DEPOSIT + CONTRIBUTION);
    assert_eq!(env.member(&member_pda(&circle, &a.key())).paid_mask, 0b1);
}

#[test]
fn contribute_twice_in_the_same_round_fails_already_paid() {
    let mut env = Env::new();
    let (circle, a, _b) = active_pair(&mut env);
    env.contribute(&circle, &a).unwrap();

    let res = env.contribute(&circle, &a);
    assert_eq!(custom_code(&res), Some(code(CircleError::AlreadyPaid)), "{:?}", res.map(|_| ()));
    assert_eq!(env.token_balance(&vault_pda(&circle)), 2 * DEPOSIT + CONTRIBUTION);
}

#[test]
fn contribute_by_a_non_member_fails_and_moves_nothing() {
    let mut env = Env::new();
    let (circle, _a, _b) = active_pair(&mut env);
    let outsider = env.player(WALLET_TOKENS);

    assert!(env.contribute(&circle, &outsider).is_err());
    assert_eq!(env.token_balance(&outsider.token), WALLET_TOKENS);
    assert_eq!(env.token_balance(&vault_pda(&circle)), 2 * DEPOSIT);
}

#[test]
fn contribute_on_an_open_circle_fails_not_active() {
    let mut env = Env::new();
    let circle = env.open_circle(3);
    let a = env.player(WALLET_TOKENS);
    env.join(&circle, &a).unwrap();

    let res = env.contribute(&circle, &a);
    assert_eq!(custom_code(&res), Some(code(CircleError::NotActive)), "{:?}", res.map(|_| ()));
}

#[test]
fn contribute_with_wrong_mint_token_account_fails_wrong_mint() {
    let mut env = Env::new();
    let (circle, a, _b) = active_pair(&mut env);
    let other_mint = env.new_mint();
    let bad_token = env.token_account_for(&other_mint, &a.wallet.pubkey(), WALLET_TOKENS);

    let ix = contribute_ix(&a.wallet.pubkey(), &circle, &bad_token);
    let res = env.send(&[ix], &a.wallet, &[]);
    assert_eq!(custom_code(&res), Some(code(CircleError::WrongMint)), "{:?}", res.map(|_| ()));
}
