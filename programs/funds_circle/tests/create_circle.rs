mod common;

use {
    common::*,
    funds_circle::{error::CircleError, state::CircleStatus},
    solana_signer::Signer,
};

#[test]
fn harness_clock_can_be_warped() {
    let mut env = Env::new();
    let before = env.now();
    env.warp_secs(120);
    assert_eq!(env.now(), before + 120);
}

#[test]
fn create_circle_valid_params_stores_open_circle_with_no_members() {
    let mut env = Env::new();
    let creator = env.user();
    let ix = create_circle_ix(&creator.pubkey(), &env.mint, 1, CONTRIBUTION, DEPOSIT, 4, ROUND_SECS);

    let res = env.send(&[ix], &creator, &[]);
    assert!(res.is_ok(), "create failed: {:?}", res.err());

    let circle_key = circle_pda(&creator.pubkey(), 1);
    let circle = env.circle(&circle_key);
    assert_eq!(circle.creator, creator.pubkey());
    assert_eq!(circle.mint, env.mint);
    assert_eq!(circle.circle_id, 1);
    assert_eq!(circle.contribution, CONTRIBUTION);
    assert_eq!(circle.deposit, DEPOSIT);
    assert_eq!(circle.max_members, 4);
    assert_eq!(circle.member_count, 0);
    assert_eq!(circle.round_secs, ROUND_SECS);
    assert_eq!(circle.current_round, 0);
    assert_eq!(circle.status, CircleStatus::Open);
    assert!(env.svm.get_account(&vault_pda(&circle_key)).is_some(), "vault exists");
}

fn assert_rejected(contribution: u64, deposit: u64, max_members: u8, round_secs: i64) {
    let mut env = Env::new();
    let creator = env.user();
    let ix = create_circle_ix(&creator.pubkey(), &env.mint, 1, contribution, deposit, max_members, round_secs);
    let res = env.send(&[ix], &creator, &[]);
    assert_eq!(
        custom_code(&res),
        Some(code(CircleError::InvalidParams)),
        "expected InvalidParams for ({contribution},{deposit},{max_members},{round_secs}), got {:?}",
        res.map(|_| ()).map_err(|e| e.err)
    );
}

#[test]
fn create_circle_rejects_single_member() {
    assert_rejected(CONTRIBUTION, DEPOSIT, 1, ROUND_SECS);
}

#[test]
fn create_circle_rejects_seven_members() {
    assert_rejected(CONTRIBUTION, DEPOSIT, 7, ROUND_SECS);
}

#[test]
fn create_circle_rejects_deposit_below_contribution() {
    assert_rejected(CONTRIBUTION, CONTRIBUTION - 1, 4, ROUND_SECS);
}

#[test]
fn create_circle_rejects_round_shorter_than_30_seconds() {
    assert_rejected(CONTRIBUTION, DEPOSIT, 4, 29);
}

#[test]
fn create_circle_rejects_a_round_longer_than_the_maximum() {
    assert_rejected(CONTRIBUTION, DEPOSIT, 4, funds_circle::MAX_ROUND_SECS + 1);
}

#[test]
fn create_circle_rejects_an_i64_max_round_length_that_would_overflow_the_deadline() {
    assert_rejected(CONTRIBUTION, DEPOSIT, 4, i64::MAX);
}

#[test]
fn create_circle_rejects_zero_contribution() {
    assert_rejected(0, 0, 4, ROUND_SECS);
}
