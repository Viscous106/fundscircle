# fundsCircle (on-chain rotating savings circle) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Solana (Anchor) program plus a small web app where a group runs a rotating savings circle (chit fund / ajo / tanda) with the pot held in on-chain escrow and defaults covered by security deposits.

**Architecture:** One Anchor program (`funds_circle`) with two account types (`Circle`, `Member`) and a PDA-owned SPL token vault. A permissionless `payout` crank advances rounds. A Next.js client talks to it with wallet-adapter; a scripted demo drives a full cycle with short rounds for the video.

**Tech Stack:** Rust + Anchor 1.2.2 (installed, verified), Solana CLI 4.1.2, SPL Token (legacy), TypeScript, Next.js (App Router), @solana/wallet-adapter, LiteSVM for clock-warping tests (spike in Task 0, fallback below).

**Spec:** This file, section "Spec" below.

## Clock (all times IST, Sun 29 Nov 2026)

Submission cutoff is **inferred** as ~12:30 IST (07:00 UTC) from the dashboard countdown read earlier (20h31m at 10:31 UTC on 28 Nov). Re-read the countdown on the dashboard before relying on it.

| Window | Clock | Content |
|---|---|---|
| Build (6h) | 00:30 – 06:30 | Tasks 0–8: working end-to-end on devnet |
| **Checkpoint** | **06:30** | Full cycle runs on devnet + UI. **User makes the repo public and does the first Vercel deploy now** (surfaces hosting problems early). **Submit a valid draft to the dashboard** (the form is editable until the cutoff) |
| Improve (4h) | 06:30 – 10:30 | User-led changes (below) + Task 9. Rough demo video recorded by 09:00 as a fallback |
| Final video | 10:30 – 11:15 | Re-record the video on the final build; user redeploys and pushes the final commit |
| **Code freeze** | **11:15** | From here only fixes for failures found in the final checks. No features |
| Fix window | 11:15 – 12:00 | Run the failure kit below against the **live** URL; fix, redeploy, re-check |
| Final form check | 12:00 – 12:15 | Re-open the dashboard form, confirm every field, links open, video plays, address matches. Re-read the countdown. ~15 min margin to the cutoff |

Scope-cut order if behind (cut in this order): Pollar → shuffled payout order → UI polish → `leave_circle` UI. Never cut: deposits/default cover, devnet deploy, README with program address, demo video.

## Milestones (stop-and-verify flow)

Rule: at the end of each milestone Claude stops, shows what to verify, and prints the commit commands. The user verifies and commits; the next milestone starts only on the user's go. (This overrides the "continuous execution" default of the executing-plans skill.)

| # | Milestone | Tasks | What the user sees (how to verify) | Target (IST) |
|---|---|---|---|---|
| M1 | **Foundation** | 0–1 | `anchor build && cargo test` → 7 tests pass; create_circle validates its parameters | ~01:30 |
| M2 | **Join & contribute** | 2–3 | `cargo test` → members join (deposit lands in vault), leave while Open, contribute once per round | ~02:45 |
| M3 | **Payout & defaults (program complete)** | 4–5 | `cargo test` → full 4-member cycle test passes; a defaulter is covered by their deposit; tokens conserved. Fresh security review of the program | ~04:15 |
| M4 | **Live on devnet** | 6 | Program address on a devnet explorer; `demo-cycle.ts` prints a whole cycle with one covered default. Needs the deployer funded by the user | ~05:00 |
| M5 | **App shell** | 7 | `pnpm dev`: connect wallet on devnet, see a circle's live state read from chain | ~05:45 |
| M6 | **Playable app (checkpoint)** | 8 | In the browser: create, join, contribute, payout, claim. User makes repo public, first Vercel deploy, submits a draft to the dashboard | ~06:30 |
| M7 | **Submission pack** | 9 | README, demo script, form copy; draft video | after improvements |

Improvement window (06:30–10:30) runs after M6, user-led. Code freeze 11:15.

## Working with the user's changes

The user reviews the running project and decides the changes. Process: they describe the change, we discuss the approach and its cost against the clock, then implement. Anything that touches the program (instruction logic, account layout) costs a redeploy and a test update, so it must be agreed before 08:30 and nothing program-side changes after 10:30. UI-only changes are allowed until the 11:15 freeze.

## Last-moment failure kit

Check these on the live deployment during the fix window; each has a pre-decided response:

| Failure | Response |
|---|---|
| Devnet RPC slow / rate-limited | `NEXT_PUBLIC_RPC_URL` env var read by `config.ts`; switch to another RPC. Keep one alternate URL ready |
| Wallet won't connect / wrong network | UI shows a "switch to devnet" notice; the video can fall back to `demo-cycle.ts` terminal output plus the UI view |
| Program bug found after deploy | Program is deployed **upgradeable**; hotfix with `anchor upgrade` using the same deployer keypair (backed up outside the repo). Same program ID, no frontend change |
| Round timing flaky in the video | Demo uses `round_secs = 45`; pre-create a circle one round from completion as a backup take |
| Vercel build fails | Run `pnpm build` locally before every push; keep the last good deployment promoted |
| Test token faucet empty / airdrop limited | Deployer holds spare test tokens and devnet SOL; top up from the dashboard's Devnet faucets by 06:30 |
| Video over 3:00 | Hard limit. Rehearse to 2:30; trim before upload |
| Form rejects a field | The draft is already submitted from 06:30, so only edits remain |

## Spec

**Problem:** Rotating savings circles (chit funds, ajo/esusu, chama, tandas) run on trust: the organiser can vanish with the pot, or a member who already received the pot can stop paying. Common in India, Africa and Latin America (most of this hackathon's directory).

**Mechanics:**
- Creator makes a circle: `max_members` (2–6), `contribution` per round, `deposit` (≥ `contribution`), `round_secs` (≥ 30), a mint.
- Members join by paying `deposit` into the vault. When the circle fills, it becomes Active and round 0 starts. Payout order = join order (index).
- Each round every member calls `contribute` (pays `contribution`).
- `payout` (anyone may call) runs when all members paid OR `round_secs` elapsed. Recipient = member whose index equals `current_round`. Each unpaid member's shortfall is taken from their `deposit_left`. Recipient gets contributions received plus covered shortfalls. Then `current_round += 1`. After the last round, status = Completed.
- After Completed, each member calls `claim_deposit` to get back their remaining deposit.
- While Open (not full), any member may `leave_circle` and get their deposit back; if they are not the newest member, the newest member (passed as the one remaining account) is moved into the freed slot so indexes stay dense. (Changed after the security review: "only the newest may leave" let a stranger lock an earlier member's deposit.)
- A recipient who has not paid is not charged for their own share (it is simply absent from their pot); other non-payers are covered from their deposit, up to one contribution per round.

**Honest limits (put in README):** `deposit = contribution` covers one missed payment; a member who receives early and then defaults on later rounds can leave the pot short. UI shows "covers N missed payments" = `floor(deposit / contribution)`. Recommended deposit for a full guarantee is `contribution × (max_members − 1)`. Join order is the payout order (no on-chain randomness in v1).

**Main-track checklist (from the dashboard):** unique Rust program deployed to devnet; program address in README; public GitHub repo with setup instructions; demo video < 3 min (strict); live demo link. Form answer: "built during the hackathon."

## Global Constraints

- Anchor 1.2.2, Solana CLI 4.1.2, rustc 1.98 (already installed; `anchor`/`avm` need the Bash sandbox disabled because of `~/.avm`, `~/.cargo`).
- Devnet only. Never use `solana config set`; always pass `--url devnet --keypair .keys/deployer.json`. `.keys/` is gitignored.
- Token = legacy SPL Token, own test mint with 6 decimals (switchable by config).
- Checked arithmetic everywhere (`checked_add`/`checked_mul`); no `unwrap()` in instruction code.
- `max_members` ∈ [2, 6]; `round_secs` ∈ [30, 7,776,000] (90 days); `deposit` ≥ `contribution`.
- Repo must be **public** and open source for submission. Git: Claude prints the commit/push commands, the user runs them.
- Demo video < 3 minutes.

## Review Focus

Failure modes the spec implies but a happy-path build would miss (each is pinned by a test in the named task):

1. Payout called twice for the same round: second call must fail (Task 4).
2. Payout with a recipient token account that isn't the scheduled member's, or a wrong-mint account (Task 4).
3. A member who never pays: deposit covers it, pot stays whole; deposit smaller than the contribution makes the pot short without underflow or panic (Task 4).
4. Boundary parameters: `max_members` 1 and 7, `deposit < contribution`, `round_secs` 29, join after full, contribute twice in a round (Tasks 1–3).
5. `claim_deposit` before Completed or a second time; `leave_circle` after the circle is Active (Tasks 2, 5).

---

### Task 0: Toolchain smoke test and scaffold

**Files:**
- Create: `~/Viscous/hackathon/fundscircle/` (project root, `anchor init`), `.gitignore` incl. `.keys/`, `scripts/airdrop.sh`

**Interfaces:**
- Produces: a building empty program `funds_circle`; devnet deployer keypair at `.keys/deployer.json`; decided test harness (LiteSVM or fallback); the TS client package name that matches Anchor 1.2.2 (`@coral-xyz/anchor` vs `@anchor-lang/core`), recorded in `README.md`.

- [ ] **Step 1: Scaffold.** `anchor init fundscircle` (sandbox disabled), rename the program to `funds_circle`, add `.keys/` to `.gitignore`.
- [ ] **Step 2: Prove the build works on NixOS.** `anchor build`. Expected: produces `target/deploy/funds_circle.so`. First build is slow (platform-tools); do this before anything else.
- [ ] **Step 3: Create the devnet deployer keypair** `solana-keygen new -o .keys/deployer.json --no-bip39-passphrase` (needs user OK: it creates a throwaway devnet key). Fund it from the faucets on the dashboard's Devnet page (the CLI airdrop is rate-limited).
- [ ] **Step 4: Harness spike (15 min cap).** Write one failing-then-passing test that creates a LiteSVM instance, loads the program, and warps the clock with `setClock`. If it can't work in 15 min, fallback: add a `short-rounds` cargo feature lowering `MIN_ROUND_SECS` to 2 for tests, and run tests on `solana-test-validator` with real sleeps.
- [ ] **Step 5: Verify.** `anchor test` runs one trivial test green.

### Task 1: State, errors, `create_circle`

**Files:**
- Create: `programs/funds_circle/src/{state.rs,errors.rs,instructions/mod.rs,instructions/create_circle.rs}`; modify `lib.rs`
- Test: `tests/funds_circle.test.ts`

**Interfaces:**
- Produces: `Circle { creator: Pubkey, mint: Pubkey, circle_id: u64, contribution: u64, deposit: u64, max_members: u8, member_count: u8, round_secs: i64, current_round: u8, round_start: i64, status: CircleStatus, bump: u8 }`, PDA seeds `["circle", creator, circle_id.to_le_bytes()]`; `Member { circle: Pubkey, wallet: Pubkey, index: u8, paid_mask: u8, deposit_left: u64, bump: u8 }`, PDA seeds `["member", circle, wallet]`; `enum CircleStatus { Open, Active, Completed }`; vault = token account at seeds `["vault", circle]` with authority = Circle PDA; `create_circle(ctx, circle_id: u64, contribution: u64, deposit: u64, max_members: u8, round_secs: i64) -> Result<()>`; `CircleError` variants `InvalidParams, CircleNotOpen, CircleFull, NotActive, AlreadyPaid, RoundNotOver, WrongRecipient, WrongMint, NotCompleted, NothingToClaim, MathOverflow, Unauthorized`.

- [ ] **Step 1: Failing tests** `create_circle: valid params stores circle with status Open and member_count 0`, and `rejects max_members 1, max_members 7, deposit < contribution, round_secs 29` (each asserts `InvalidParams`).
- [ ] **Step 2: Run, expect FAIL** (program has no instruction).
- [ ] **Step 3: Implement** `create_circle` (init Circle PDA and vault token account; validate params against Global Constraints).
- [ ] **Step 4: Run, expect PASS.**

### Task 2: `join_circle`, `leave_circle`

**Files:** Create `instructions/{join_circle,leave_circle}.rs`; modify `lib.rs`, tests.

**Interfaces:**
- Consumes: Task 1 accounts.
- Produces: `join_circle(ctx) -> Result<()>` (accounts: `circle`, `member` (init), `vault`, `member_token`, `wallet` signer), `leave_circle(ctx) -> Result<()>` (closes `member`, refunds `deposit_left`, decrements `member_count`; indexes stay dense: only allowed for the last-joined member, else the later members' indexes break, so v1 restricts leaving to `index == member_count - 1`).

- [ ] **Step 1: Failing tests:** `join: moves deposit into vault, assigns index = previous member_count`; `join: filling the circle sets status Active and round_start to the clock`; `join: (max+1)th join fails CircleNotOpen/CircleFull`; `join: wrong-mint token account fails WrongMint`; `leave: last joiner gets deposit back while Open`; `leave: fails once Active`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** both instructions.
- [ ] **Step 4: Run, expect PASS.**

### Task 3: `contribute`

**Files:** Create `instructions/contribute.rs`; modify `lib.rs`, tests.

**Interfaces:**
- Produces: `contribute(ctx) -> Result<()>`: requires Active; transfers `contribution` from member to vault; sets bit `current_round` in `Member.paid_mask`.

- [ ] **Step 1: Failing tests:** `contribute: transfers exactly contribution and sets paid bit`; `contribute twice in same round fails AlreadyPaid`; `contribute by non-member fails`; `contribute on Open circle fails NotActive`.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement.** **Step 4: Run, expect PASS.**

### Task 4: `payout` (round advance, default cover)

**Files:** Create `instructions/payout.rs`; modify `lib.rs`, tests.

**Interfaces:**
- Produces: `payout(ctx) -> Result<()>`; accounts: `circle`, `vault`, `recipient_token` (must be the token account owned by the member whose index == `current_round`), `payer` signer (anyone), `remaining_accounts` = all `Member` PDAs of the circle. Rule: allowed if every member's bit for `current_round` is set OR `clock >= round_start + round_secs`, else `RoundNotOver`. For each unpaid member, take `min(contribution, deposit_left)` from their `deposit_left`. Recipient receives `paid_count × contribution + covered`. Then `current_round += 1`, `round_start = clock`; if it was the last round, `status = Completed`.

- [ ] **Step 1: Failing tests (use clock warp):** `payout: all paid, pays recipient contribution × members`; `payout before deadline with a missing payer fails RoundNotOver`; `payout after deadline: missing member's deposit_left drops by contribution, recipient still gets full pot`; `deposit < contribution: recipient gets a short pot, no panic`; `payout twice same round fails` (second call sees the next round and the wrong recipient/not-over conditions); `wrong recipient token account fails WrongRecipient`; `wrong-mint account fails WrongMint`; `last round sets Completed`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** `payout` with checked math; sign vault transfers with the Circle PDA seeds.
- [ ] **Step 4: Run, expect PASS.**

### Task 5: `claim_deposit` and full-cycle test

**Files:** Create `instructions/claim_deposit.rs`; modify `lib.rs`, tests.

**Interfaces:**
- Produces: `claim_deposit(ctx) -> Result<()>`: requires Completed; transfers `deposit_left` to the member, sets it to 0.

- [ ] **Step 1: Failing tests:** `claim before Completed fails NotCompleted`; `claim returns deposit_left, second claim fails NothingToClaim`; `full cycle of 4 members, one defaults once: vault ends at 0 after everyone claims, and total tokens are conserved`.
- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS).
- [ ] **Step 5: Security pass.** Ask a fresh reviewer on the strongest model to review the whole program (account validation, PDA seeds, signer checks, arithmetic) **before** the devnet deploy.

### Task 6: Devnet deploy, test mint, demo script

**Files:** Create `scripts/{create-test-mint.ts,faucet.ts,demo-cycle.ts}`, `deployments.json`.

**Interfaces:**
- Produces: program id and mint address in `deployments.json` (read by the app and README); `demo-cycle.ts` creates a circle with `round_secs = 45`, 4 throwaway member keypairs (funded from the deployer), runs contribute → payout across all rounds with one member deliberately skipping a payment, and prints each step.

- [ ] **Step 1: Deploy** `anchor deploy --provider.cluster devnet --provider.wallet .keys/deployer.json`; record the program id in `Anchor.toml`, `lib.rs` `declare_id!`, `deployments.json`.
- [ ] **Step 2: Create the test mint** and a faucet script that mints test tokens to any address.
- [ ] **Step 3: Run `demo-cycle.ts` on devnet.** Expected: finishes, prints one defaulted round covered by deposit, and ends with deposits claimed.

### Task 7: Web app scaffold, wallet, program client

**Files:** Create `app/` (Next.js), `app/lib/{program.ts,pdas.ts,config.ts}`, `app/components/{WalletButton,Providers}.tsx`.

**Interfaces:**
- Consumes: IDL from Task 6, `deployments.json`.
- Produces: `getProgram(connection, wallet): Program`; `circlePda(creator: PublicKey, id: bigint): PublicKey`; `memberPda(circle, wallet)`; `vaultPda(circle)`; `fetchCircle(address)`, `fetchMembers(circle)`.

- [ ] **Step 1: Scaffold + providers.** **Step 2: Failing unit test** `pdas.test.ts`: `circlePda` equals the address the demo script printed in Task 6. **Step 3: Implement. Step 4: Run, PASS.** **Step 5: Wallet connects on devnet in the browser** (manual check).

### Task 8: Screens: create, join, contribute, payout

**Files:** Create `app/app/page.tsx` (list + create form), `app/app/circle/[address]/page.tsx` (detail), `app/components/{CircleCard,RoundTimeline,MemberList}.tsx`.

**Interfaces:**
- Consumes: Task 7 client. Produces the four actions as buttons with clear state: Join, Contribute, Payout (enabled when callable), Claim deposit.

- [ ] **Step 1: Create form** (validates the same bounds as Global Constraints; shows "covers N missed payments").
- [ ] **Step 2: Detail page:** members, who has paid this round, countdown to `round_start + round_secs`, whose turn to receive, vault balance.
- [ ] **Step 3: Actions** wired to the program with error toasts mapped from `CircleError`.
- [ ] **Step 4: Verify end to end in a browser** with two wallets (or one wallet plus the demo script's members). This is the **06:30 checkpoint**.

### Task 9: Submission pack (draft at 06:30, polish in the buffer)

**Files:** Create `README.md`, `docs/demo-script.md`, `docs/submission-copy.md`.

- [ ] **Step 1: README:** problem, mechanics, honest limits (above), program id + mint (devnet), setup, "what was built during the hackathon: everything."
- [ ] **Step 2: Demo script (< 3 min):** problem 20s → create + join → short-round cycle with one missed payment covered on-chain → claim. Under 2:30 leaves margin.
- [ ] **Step 3: Submission copy** for the form fields (name, one-liner ≤ 120 chars, description ≤ 300 words, tech stack, images list).
- [ ] **Step 4: Fill the dashboard form in the browser (the user presses the final submit).**

## Improvement window (06:30 – 10:30), pick with the user

Candidates, roughly by value per hour: (a) fairer payout order (commit-reveal or slot-hash shuffle, with caveats); (b) deposit-sizing helper and risk indicator in the UI; (c) event history / activity feed; (d) mobile-first UI polish; (e) Pollar integration (**20-minute docs spike first**: only proceed if the SDK exposes a Solana signer compatible with our transactions; the Pollar track needs a README section on the integration and a ≤ 2 min video); (f) whatever improvements the user has in mind.

## Self-review

- Spec coverage: create/join/leave/contribute/payout/claim each have a task; main-track checklist items map to Tasks 6 and 9. Gap noted deliberately: live demo link needs a hosting deploy (user's Vercel/GitHub action), listed in open items.
- Type consistency: `CircleError` variants used in tests match the list in Task 1; `Member.paid_mask` is u8, which caps members at 8 (we cap at 6).
- Proportion: plan describes decisions and tests, not code bodies.
