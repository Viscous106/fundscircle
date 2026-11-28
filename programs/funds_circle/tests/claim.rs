mod common;

use {
    common::*,
    funds_circle::{error::CircleError, state::CircleStatus},
};

fn assert_code(res: &TxResult, e: CircleError) {
    assert_eq!(
        custom_code(res),
        Some(code(e)),
        "unexpected result: {:?}",
        res.as_ref().map(|_| ()).map_err(|f| f.err.clone())
    );
}

#[test]
fn claim_before_the_circle_is_completed_fails_not_completed() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(2);

    let res = env.claim(&circle, &players[0]);
    assert_code(&res, CircleError::NotCompleted);
}

#[test]
fn claim_returns_the_remaining_deposit_and_a_second_claim_fails_nothing_to_claim() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(2);
    let refs: Vec<&Player> = players.iter().collect();
    for r in 0..2 {
        env.contribute_all(&circle, &refs);
        env.payout_to(&circle, &players[r], &players).unwrap();
    }
    assert_eq!(env.circle(&circle).status, CircleStatus::Completed);
    let before = env.token_balance(&players[0].token);

    let res = env.claim(&circle, &players[0]);
    assert!(res.is_ok(), "claim failed: {:?}", res.err());
    assert_eq!(env.token_balance(&players[0].token), before + DEPOSIT);
    assert_eq!(env.member(&member_pda(&circle, &players[0].key())).deposit_left, 0);

    let again = env.claim(&circle, &players[0]);
    assert_code(&again, CircleError::NothingToClaim);
    assert_eq!(env.token_balance(&players[0].token), before + DEPOSIT);
}

#[test]
fn full_cycle_of_four_with_one_default_conserves_every_token() {
    let mut env = Env::new();
    let (circle, players) = env.active_circle(4);

    for round in 0..4usize {
        if round == 1 {
            // Player 3 skips round 1; the others pay, then the deadline passes.
            env.contribute_all(&circle, &[&players[0], &players[1], &players[2]]);
            env.warp_secs(ROUND_SECS);
        } else {
            let refs: Vec<&Player> = players.iter().collect();
            env.contribute_all(&circle, &refs);
        }
        let recipient = &players[round];
        let before = env.token_balance(&recipient.token);
        env.payout_to(&circle, recipient, &players).unwrap();
        assert_eq!(
            env.token_balance(&recipient.token),
            before + 4 * CONTRIBUTION,
            "round {round}: recipient gets the full pot even with a covered default"
        );
    }

    let c = env.circle(&circle);
    assert_eq!(c.status, CircleStatus::Completed);
    // Deposit == contribution here, so covering the default used player 3's whole deposit.
    assert_eq!(env.member(&member_pda(&circle, &players[3].key())).deposit_left, 0);

    for p in &players[..3] {
        env.claim(&circle, p).unwrap();
    }
    let nothing = env.claim(&circle, &players[3]);
    assert_code(&nothing, CircleError::NothingToClaim);

    // Everyone paid in exactly one pot's worth and received one pot: net zero, vault empty.
    assert_eq!(env.token_balance(&vault_pda(&circle)), 0);
    for (i, p) in players.iter().enumerate() {
        assert_eq!(env.token_balance(&p.token), WALLET_TOKENS, "player {i} is made whole");
    }
}
