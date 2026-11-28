mod common;

use {
    anchor_lang::prelude::Pubkey,
    common::*,
    funds_circle::{error::CircleError, state::CircleStatus},
    solana_signer::Signer,
};

fn wallets(players: &[Player]) -> Vec<Pubkey> {
    players.iter().map(|p| p.key()).collect()
}

fn assert_code(res: &TxResult, e: CircleError) {
    assert_eq!(
        custom_code(res),
        Some(code(e)),
        "unexpected result: {:?}",
        res.as_ref().map(|_| ()).map_err(|f| f.err.clone())
    );
}

#[test]
fn payout_when_everyone_paid_gives_the_recipient_the_full_pot_and_starts_the_next_round() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    let refs: Vec<&Player> = players.iter().collect();
    env.contribute_all(&circle, &refs);
    let before = env.token_balance(&players[0].token);
    env.warp_secs(5);

    // Anyone may crank the payout: here a stranger signs.
    let res = env.payout_to(&circle, &players[0], &players);
    assert!(res.is_ok(), "payout failed: {:?}", res.err());

    assert_eq!(env.token_balance(&players[0].token), before + 3 * CONTRIBUTION);
    assert_eq!(env.token_balance(&vault_pda(&circle)), 3 * DEPOSIT);
    let c = env.circle(&circle);
    assert_eq!(c.current_round, 1);
    assert_eq!(c.round_start, env.now());
    assert_eq!(c.status, CircleStatus::Active);
}

#[test]
fn payout_before_the_deadline_with_a_missing_payer_fails_round_not_over() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    env.contribute_all(&circle, &[&players[0], &players[1]]);

    let res = env.payout_to(&circle, &players[0], &players);
    assert_code(&res, CircleError::RoundNotOver);
    assert_eq!(env.circle(&circle).current_round, 0);
}

#[test]
fn payout_after_the_deadline_covers_a_missing_payer_from_their_deposit() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    env.contribute_all(&circle, &[&players[0], &players[1]]);
    let before = env.token_balance(&players[0].token);
    env.warp_secs(ROUND_SECS);

    let res = env.payout_to(&circle, &players[0], &players);
    assert!(res.is_ok(), "payout failed: {:?}", res.err());

    // Recipient still receives the whole pot; the defaulter's deposit paid their share.
    assert_eq!(env.token_balance(&players[0].token), before + 3 * CONTRIBUTION);
    assert_eq!(env.member(&member_pda(&circle, &players[2].key())).deposit_left, DEPOSIT - CONTRIBUTION);
    assert_eq!(env.member(&member_pda(&circle, &players[0].key())).deposit_left, DEPOSIT);
    assert_eq!(env.member(&member_pda(&circle, &players[1].key())).deposit_left, DEPOSIT);
    assert_eq!(env.token_balance(&vault_pda(&circle)), 3 * DEPOSIT - CONTRIBUTION);
}

#[test]
fn payout_when_nobody_paid_covers_the_others_but_charges_the_recipient_nothing_for_their_own_share() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    let before = env.token_balance(&players[0].token);
    env.warp_secs(ROUND_SECS);

    env.payout_to(&circle, &players[0], &players).unwrap();

    // The recipient (player 0) never paid, so their own share is absent: pot = the other two shares.
    assert_eq!(env.token_balance(&players[0].token), before + 2 * CONTRIBUTION);
    assert_eq!(env.member(&member_pda(&circle, &players[0].key())).deposit_left, DEPOSIT, "recipient's deposit untouched");
    for p in &players[1..] {
        assert_eq!(env.member(&member_pda(&circle, &p.key())).deposit_left, DEPOSIT - CONTRIBUTION);
    }
    assert_eq!(env.token_balance(&vault_pda(&circle)), 3 * DEPOSIT - 2 * CONTRIBUTION);
}

#[test]
fn a_full_guarantee_deposit_keeps_honest_members_whole_when_the_first_recipient_never_pays() {
    let mut env = Env::new();
    // deposit = contribution x (members - 1): the recommended full-guarantee size.
    let (circle, players) = env.active_circle_with(4, CONTRIBUTION, 3 * CONTRIBUTION, ROUND_SECS);

    for round in 0..4usize {
        let payers: Vec<&Player> = players.iter().skip(1).collect(); // player 0 never contributes
        env.contribute_all(&circle, &payers);
        env.warp_secs(ROUND_SECS);
        let recipient = &players[round];
        let before = env.token_balance(&recipient.token);
        env.payout_to(&circle, recipient, &players).unwrap();
        let expected = if round == 0 { 3 * CONTRIBUTION } else { 4 * CONTRIBUTION };
        assert_eq!(
            env.token_balance(&recipient.token) - before,
            expected,
            "round {round}: the defaulter's own turn is short by their share; every honest turn is whole"
        );
    }

    for p in &players {
        let _ = env.claim(&circle, p); // the defaulter has nothing left to claim
    }
    for (i, p) in players.iter().enumerate().skip(1) {
        assert_eq!(env.token_balance(&p.token), WALLET_TOKENS, "honest player {i} is made whole");
    }
    assert!(env.token_balance(&players[0].token) <= WALLET_TOKENS, "the defaulter must not profit");
    assert_eq!(env.token_balance(&vault_pda(&circle)), 0);
}

#[test]
fn payout_works_with_the_maximum_round_length_once_everyone_has_paid() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle_with(3, CONTRIBUTION, DEPOSIT, funds_circle::MAX_ROUND_SECS);
    let refs: Vec<&Player> = players.iter().collect();
    env.contribute_all(&circle, &refs);

    let res = env.payout_to(&circle, &players[0], &players);
    assert!(res.is_ok(), "payout failed: {:?}", res.err());
    assert_eq!(env.circle(&circle).current_round, 1);
}

#[test]
fn repeated_default_exhausts_the_deposit_and_the_pot_is_short_without_underflow() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);

    // Round 0: player 2 defaults, deposit (== contribution) covers it down to 0.
    env.contribute_all(&circle, &[&players[0], &players[1]]);
    env.warp_secs(ROUND_SECS);
    env.payout_to(&circle, &players[0], &players).unwrap();
    assert_eq!(env.member(&member_pda(&circle, &players[2].key())).deposit_left, 0);

    // Round 1: player 2 defaults again with nothing left to cover it.
    env.contribute_all(&circle, &[&players[0], &players[1]]);
    let before = env.token_balance(&players[1].token);
    env.warp_secs(ROUND_SECS);
    let res = env.payout_to(&circle, &players[1], &players);
    assert!(res.is_ok(), "payout failed: {:?}", res.err());

    assert_eq!(env.token_balance(&players[1].token), before + 2 * CONTRIBUTION, "short pot: 2 of 3 shares");
    assert_eq!(env.member(&member_pda(&circle, &players[2].key())).deposit_left, 0);
}

#[test]
fn payout_twice_for_the_same_round_fails_the_second_time() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    let refs: Vec<&Player> = players.iter().collect();
    env.contribute_all(&circle, &refs);
    env.payout_to(&circle, &players[0], &players).unwrap();
    let vault_after_first = env.token_balance(&vault_pda(&circle));

    let res = env.payout_to(&circle, &players[1], &players);
    assert_code(&res, CircleError::RoundNotOver);
    assert_eq!(env.token_balance(&vault_pda(&circle)), vault_after_first);
    assert_eq!(env.circle(&circle).current_round, 1);
}

#[test]
fn payout_to_a_token_account_that_is_not_the_scheduled_recipients_fails() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    let refs: Vec<&Player> = players.iter().collect();
    env.contribute_all(&circle, &refs);

    // Round 0 belongs to player 0; try to route the pot to player 1.
    let res = env.payout_to(&circle, &players[1], &players);
    assert_code(&res, CircleError::WrongRecipient);
}

#[test]
fn payout_to_a_wrong_mint_token_account_fails_wrong_mint() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    let refs: Vec<&Player> = players.iter().collect();
    env.contribute_all(&circle, &refs);
    let other_mint = env.new_mint();
    let bad = env.token_account_for(&other_mint, &players[0].key(), 0);

    let payer = env.user();
    let res = env.payout(&circle, &payer, &bad, &wallets(&players));
    assert_code(&res, CircleError::WrongMint);
}

#[test]
fn payout_with_a_member_account_missing_fails_invalid_members() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    env.contribute_all(&circle, &[&players[0], &players[1]]);
    env.warp_secs(ROUND_SECS);

    // Omit the defaulter (player 2) so their deposit would not be charged.
    let payer = env.user();
    let two = vec![players[0].key(), players[1].key()];
    let res = env.payout(&circle, &payer, &players[0].token, &two);
    assert_code(&res, CircleError::InvalidMembers);
}

#[test]
fn payout_with_a_duplicated_member_account_fails_invalid_members() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(3);
    env.contribute_all(&circle, &[&players[0], &players[1]]);
    env.warp_secs(ROUND_SECS);

    // Pass player 0 twice in place of the defaulter.
    let payer = env.user();
    let dup = vec![players[0].key(), players[1].key(), players[0].key()];
    let res = env.payout(&circle, &payer, &players[0].token, &dup);
    assert_code(&res, CircleError::InvalidMembers);
    assert_eq!(env.member(&member_pda(&circle, &players[2].key())).deposit_left, DEPOSIT);
}

#[test]
fn payout_on_an_open_circle_fails_not_active() {
    let mut env = Env::new();
    let circle = env.open_circle(3);
    let a = env.player(WALLET_TOKENS);
    env.join(&circle, &a).unwrap();

    let payer = env.user();
    let res = env.payout(&circle, &payer, &a.token, &[a.key()]);
    assert_code(&res, CircleError::NotActive);
}

#[test]
fn payout_of_the_last_round_completes_the_circle() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(2);
    let refs: Vec<&Player> = players.iter().collect();

    env.contribute_all(&circle, &refs);
    env.payout_to(&circle, &players[0], &players).unwrap();
    assert_eq!(env.circle(&circle).status, CircleStatus::Active);

    env.contribute_all(&circle, &refs);
    env.payout_to(&circle, &players[1], &players).unwrap();
    let c = env.circle(&circle);
    assert_eq!(c.status, CircleStatus::Completed);
    assert_eq!(c.current_round, 2);

    // Nothing more can be paid out or contributed once completed.
    let res = env.contribute(&circle, &players[0]);
    assert_code(&res, CircleError::NotActive);
}
