# Ledger — plan: docs/superpowers/plans/2026-11-29-fundscircle.md

Executor: native (inline). No git commits are made by Claude (user rule); the user commits. "Commit" steps in the plan become printed commands at checkpoints.

Pre-flight: Task 1 produces Circle/Member/CircleError; Tasks 2-5 consume them (consistent with the plan's Interfaces blocks). Task 6 produces IDL + deployments.json consumed by Tasks 7-8. No conflicts found.

Ruling: Test harness is Anchor 1.2.2's default Rust LiteSVM template (tests in programs/funds_circle/tests/*.rs, run with `cargo test` after `anchor build`), not TypeScript — it ships with the scaffold and supports clock warping, so the Task 0 fallback is not needed — cost if wrong: none (tests already run green). Plan's `tests/funds_circle.test.ts` paths become `programs/funds_circle/tests/*.rs`.
Ruling: No git workspace/worktree/`task-done` script — the repo is not initialised and git writes are the user's — progress is tracked in this file by hand — cost if wrong: manual bookkeeping only.
Ruling: TS client package is `@anchor-lang/core` 1.2.2 (npm), not `@coral-xyz/anchor` (0.32.1) — matches Anchor 1.2.2 — cost if wrong: swap package in Task 7.

Task 0: complete — `anchor init funds_circle --no-git --no-install` merged into project dir; `anchor build` OK (2m41s, funds_circle.so 127848 B); `cargo test` → test_initialize ok (1 passed). Deployer keypair at .keys/deployer.json (gitignored), address DCocCB4vmKXkswg31YMTJJ9VX7Z7peEBxj7Z2mRhHEaD, Anchor.toml wallet → .keys/deployer.json. PENDING (user): fund deployer with devnet SOL from the dashboard's Devnet faucets before Task 6.

Ruling: Cargo.lock = scaffold's pristine lock + anchor-spl; do NOT run `cargo add`/`cargo update` freely — adding deps re-resolved Agave crates to 4.4.2 (needs rustc 1.98.1, project pins 1.89.0) and a half-downgrade broke solana-loader-v3-interface. New dev-deps must use versions already in the lock (solana-account 4.3.1, solana-transaction-error 3.4.0, solana-instruction-error 2.5.0) — cost if wrong: build breaks with E0277/MSRV errors; fix = regenerate lock from a fresh `anchor init` and re-add by hand.
Ruling: SPL fixtures (mint, token accounts) are built by hand with anchor_spl::token::spl_token state + Pack, not litesvm-token (0.17 pulls a second litesvm → type mismatch) — cost if wrong: none.
Task 1: complete — state.rs/error.rs/constants.rs, create_circle (+ zero-contribution rejection and checked pot overflow). RED watched (6 failed: got Ok(()) instead of InvalidParams / fields unset), GREEN: `cargo test` → 7 passed (harness_clock_can_be_warped, create_circle_valid_params_*, rejects single_member / seven_members / deposit_below_contribution / round_shorter_than_30_seconds / zero_contribution). Clock warp via get_sysvar/set_sysvar::<Clock> works.

Ruling: Execution is stop-and-verify per milestone (M1..M7 in the plan), not continuous — the user asked to verify and commit at each milestone before the next starts — cost if wrong: none.
Milestone M1 (Tasks 0-1): ready for user verification at 00:44 IST.

Ruling: Added error variant `NotLastMember` (appended last, code 6012; existing codes unchanged) for leave_circle by a non-newest member — the plan's variant list had no precise error for it and `Unauthorized` would mislead the UI — cost if wrong: none.
Ruling: contribute is allowed any time while the circle is Active and the member hasn't paid this round, including after the deadline but before `payout` runs (late payers still count) — matches the spec ("until payout") — cost if wrong: a defaulter can pay late and avoid the deposit hit if nobody has called payout yet.
Task 2: complete — join_circle, leave_circle. RED: 8 of 9 failed (stubs; bump unset, no deposit moved); join_with_wrong_mint passed pre-implementation because WrongMint is a declarative account constraint (kept as a guard test). GREEN: `cargo test --no-fail-fast` → 9 passed in join_leave.
Task 3: complete — contribute. RED: 5 failed; GREEN: 5 passed in contribute.
Milestone M2 (Tasks 2-3): suite = 7 + 9 + 5 = 21 passed, 0 failed; `anchor build` clean. Ready for user verification.

Ruling: Added error variant `InvalidMembers` (appended, code 6013) for malformed payout member lists (wrong count, foreign/duplicate/missing member accounts) — needed for the security-critical omit-a-defaulter attack; plan had no variant for it — cost if wrong: none.
Ruling: payout starts the next round at `now` (round_start = payout time), not previous round_start + round_secs — avoids a backlog of instantly-due rounds after a late payout — cost if wrong: rounds can drift later than a fixed calendar.
Ruling: claim_deposit does not close the Member account (rent stays locked) so a second claim returns NothingToClaim as the plan's test requires — cost if wrong: ~0.002 SOL rent per member not reclaimed (devnet only).
Task 4: complete — payout. RED: 11 of 12 failed on stubs (WrongMint passed via declarative constraint); GREEN: 12 passed in payout.rs incl. duplicate/missing member-account rejection, short pot without underflow, double payout → RoundNotOver, wrong recipient → WrongRecipient.
Task 5: complete — claim_deposit + full cycle. RED: 3 failed. Test bug found & fixed (not a program bug): in full_cycle the defaulter's deposit (== contribution) is fully consumed by the cover, so their claim correctly returns NothingToClaim; test now asserts that. GREEN: 3 passed in claim.rs.
Suite: 3+5+7+9+12 = 36 passed, 0 failed, 0 build warnings. Next: fresh security review (opus), then M3 handoff.

Task 5 step 5 (security pass): independent read-only review by a fresh opus subagent. Findings re-graded by effect and verified against the code before acting:
- Final: fixed H1 (round_secs unbounded -> payout deadline overflow locks vault forever) — create_circle_rejects_a_round_longer_than_the_maximum + ..._i64_max_round_length RED→GREEN, MAX_ROUND_SECS = 90 days; payout_works_with_the_maximum_round_length_once_everyone_has_paid guards it. Suite 42/42.
- Final: fixed M1 (unpaid recipient's own share was taken from their own deposit and paid back to themselves, breaking the "deposit = contribution x (n-1) is a full guarantee" claim and letting a first-turn defaulter profit by one contribution) — payout_when_nobody_paid_covers_the_others_but_charges_the_recipient_nothing_for_their_own_share + a_full_guarantee_deposit_keeps_honest_members_whole_when_the_first_recipient_never_pays RED→GREEN, suite 42/42.
- Final: fixed M3 (a stranger joining an Open circle could strand an earlier member's deposit because only the newest member could leave) — any_member_can_leave_..._takes_their_slot, leaving_a_non_newest_slot_without_the_newest_member_account_fails_invalid_members, leaving_with_a_member_that_is_not_the_newest_fails_invalid_members RED→GREEN; removed now-unused error NotLastMember (error codes after it shift down by one; nothing deployed yet); extracted load_member/store_member in state.rs shared by payout and leave. Suite 42/42.
- Final: Ruling: M2 (member defaults BEFORE their own turn then collects a full pot when deposit < contribution x (n-1)) not changed in the program — with M1 fixed it is closed exactly when deposit >= contribution x (n-1); whether to enforce that as an on-chain minimum (safer, locks more capital) or only recommend it in the UI is a product decision surfaced to the user — cost if wrong: with the minimum deposit (= contribution) a determined defaulter can still profit; documented limit.
- Final: minor (deferred): L1 mint freeze_authority not checked (enforcing None would reject real USDC; demo uses our own mint) — show the mint in the UI.
- Final: minor (deferred): L2 Member/Circle/vault rent never reclaimed (about 0.002 SOL each, devnet).
- Final: Declined-to-judge items from the reviewer (payout front-running at the deadline; open joining/Sybils) stand: follow from the documented "accepted until payout" rule and the open-join product choice.
Milestone M3 (Tasks 4-5 + review): `cargo test` 3+5+9+11+14 = 42 passed, 0 failed; `anchor build` clean, no warnings. Ready for user verification; open decision: M2 minimum deposit.
