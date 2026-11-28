mod common;

use {
    common::*,
    funds_circle::{error::CircleError, state::CircleStatus},
};

const WALLET_TOKENS: u64 = 1_000_000_000;

#[test]
fn join_moves_deposit_into_vault_and_assigns_sequential_index() {
    let mut env = Env::new();
    let circle = env.open_circle(4);
    let a = env.player(WALLET_TOKENS);
    let b = env.player(WALLET_TOKENS);

    let res = env.join(&circle, &a);
    assert!(res.is_ok(), "join a failed: {:?}", res.err());
    let ma = env.member(&member_pda(&circle, &a.key()));
    assert_eq!(ma.index, 0);
    assert_eq!(ma.deposit_left, DEPOSIT);
    assert_eq!(ma.paid_mask, 0);
    assert_eq!(env.token_balance(&vault_pda(&circle)), DEPOSIT);
    assert_eq!(env.token_balance(&a.token), WALLET_TOKENS - DEPOSIT);

    assert!(env.join(&circle, &b).is_ok());
    assert_eq!(env.member(&member_pda(&circle, &b.key())).index, 1);
    assert_eq!(env.token_balance(&vault_pda(&circle)), 2 * DEPOSIT);
    let c = env.circle(&circle);
    assert_eq!(c.member_count, 2);
    assert_eq!(c.status, CircleStatus::Open);
}

#[test]
fn join_filling_the_circle_activates_it_and_starts_round_zero() {
    let mut env = Env::new();
    env.warp_secs(1_000); // make "now" distinguishable from the unset round_start of 0
    let circle = env.open_circle(2);
    let a = env.player(WALLET_TOKENS);
    let b = env.player(WALLET_TOKENS);

    env.join(&circle, &a).unwrap();
    assert_eq!(env.circle(&circle).status, CircleStatus::Open);
    env.join(&circle, &b).unwrap();

    let c = env.circle(&circle);
    assert_eq!(c.status, CircleStatus::Active);
    assert_eq!(c.current_round, 0);
    assert_eq!(c.round_start, env.now());
    assert!(c.round_start > 0);
}

#[test]
fn join_after_circle_is_full_fails_circle_not_open() {
    let mut env = Env::new();
    let circle = env.open_circle(2);
    let (a, b, late) = (env.player(WALLET_TOKENS), env.player(WALLET_TOKENS), env.player(WALLET_TOKENS));
    env.join(&circle, &a).unwrap();
    env.join(&circle, &b).unwrap();

    let res = env.join(&circle, &late);
    assert_eq!(custom_code(&res), Some(code(CircleError::CircleNotOpen)), "{:?}", res.map(|_| ()));
    assert_eq!(env.token_balance(&late.token), WALLET_TOKENS);
}

#[test]
fn join_with_wrong_mint_token_account_fails_wrong_mint() {
    let mut env = Env::new();
    let circle = env.open_circle(3);
    let wallet = env.user();
    let other_mint = env.new_mint();
    let token = env.token_account_for(&other_mint, &solana_signer::Signer::pubkey(&wallet), WALLET_TOKENS);
    let p = Player { wallet, token };

    let res = env.join(&circle, &p);
    assert_eq!(custom_code(&res), Some(code(CircleError::WrongMint)), "{:?}", res.map(|_| ()));
}

#[test]
fn join_twice_with_same_wallet_fails_and_moves_nothing() {
    let mut env = Env::new();
    let circle = env.open_circle(3);
    let a = env.player(WALLET_TOKENS);
    env.join(&circle, &a).unwrap();

    assert!(env.join(&circle, &a).is_err());
    assert_eq!(env.token_balance(&vault_pda(&circle)), DEPOSIT);
    assert_eq!(env.circle(&circle).member_count, 1);
}

#[test]
fn leave_last_joiner_gets_deposit_back_while_open() {
    let mut env = Env::new();
    let circle = env.open_circle(4);
    let a = env.player(WALLET_TOKENS);
    let b = env.player(WALLET_TOKENS);
    env.join(&circle, &a).unwrap();
    env.join(&circle, &b).unwrap();

    let res = env.leave(&circle, &b);
    assert!(res.is_ok(), "leave failed: {:?}", res.err());
    assert_eq!(env.token_balance(&b.token), WALLET_TOKENS);
    assert_eq!(env.token_balance(&vault_pda(&circle)), DEPOSIT);
    assert_eq!(env.circle(&circle).member_count, 1);
    assert!(env.svm.get_account(&member_pda(&circle, &b.key())).is_none(), "member account closed");
}

#[test]
fn leave_then_a_new_joiner_takes_the_freed_index() {
    let mut env = Env::new();
    let circle = env.open_circle(4);
    let (a, b, c) = (env.player(WALLET_TOKENS), env.player(WALLET_TOKENS), env.player(WALLET_TOKENS));
    env.join(&circle, &a).unwrap();
    env.join(&circle, &b).unwrap();
    env.leave(&circle, &b).unwrap();

    env.join(&circle, &c).unwrap();
    assert_eq!(env.member(&member_pda(&circle, &c.key())).index, 1);
}

#[test]
fn leave_fails_for_a_member_who_is_not_the_last_joiner() {
    let mut env = Env::new();
    let circle = env.open_circle(4);
    let (a, b) = (env.player(WALLET_TOKENS), env.player(WALLET_TOKENS));
    env.join(&circle, &a).unwrap();
    env.join(&circle, &b).unwrap();

    let res = env.leave(&circle, &a);
    assert_eq!(custom_code(&res), Some(code(CircleError::NotLastMember)), "{:?}", res.map(|_| ()));
    assert_eq!(env.token_balance(&vault_pda(&circle)), 2 * DEPOSIT);
}

#[test]
fn leave_fails_once_the_circle_is_active() {
    let mut env = Env::new();
    let circle = env.open_circle(2);
    let (a, b) = (env.player(WALLET_TOKENS), env.player(WALLET_TOKENS));
    env.join(&circle, &a).unwrap();
    env.join(&circle, &b).unwrap();

    let res = env.leave(&circle, &b);
    assert_eq!(custom_code(&res), Some(code(CircleError::CircleNotOpen)), "{:?}", res.map(|_| ()));
    assert_eq!(env.token_balance(&vault_pda(&circle)), 2 * DEPOSIT);
}
