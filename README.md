# fundsCircle

**A savings circle on Solana, where the pot sits in a program instead of in someone's pocket.**

Around the world, groups save together by taking turns: everyone pays in each round and one member receives the whole pot, until everyone has had a turn. It's a *chit fund* in India, *ajo* or *esusu* in Nigeria, a *tanda* in Mexico, a *chama* in Kenya. It runs on trust, and trust is where it breaks: the organiser can disappear with the money, or a member who has already received the pot can stop paying.

fundsCircle moves the money into an on-chain escrow and the rules into code. Nobody holds the pot, and a member who misses a payment is covered by their own deposit, so the others still get paid in full.

![fundsCircle home page: a live circle drawn as a ring of seats, with the pot in the middle](docs/images/home.png)

- **Live demo:** https://YOUR-APP.vercel.app (devnet, test tokens only) <!-- TODO: add the Vercel URL -->
- **Demo video:** https://YOUR-VIDEO-LINK <!-- TODO: add the video link (under 3 minutes) -->
- **Network:** Solana **devnet**

## On-chain addresses (devnet)

| | Address |
|---|---|
| Program `funds_circle` | [`7HYXLtECnU5YvpWzgevR3DVaq7Wbjd1gG5SbR1nf5fod`](https://explorer.solana.com/address/7HYXLtECnU5YvpWzgevR3DVaq7Wbjd1gG5SbR1nf5fod?cluster=devnet) |
| Test token (6 decimals) | [`5jKhNG3Hwc5jQE8u8G8q94DnKJgw5f1tvbFeLVu8Sb1e`](https://explorer.solana.com/address/5jKhNG3Hwc5jQE8u8G8q94DnKJgw5f1tvbFeLVu8Sb1e?cluster=devnet) |
| Program upgrade authority | [`DCocCB4vmKXkswg31YMTJJ9VX7Z7peEBxj7Z2mRhHEaD`](https://explorer.solana.com/address/DCocCB4vmKXkswg31YMTJJ9VX7Z7peEBxj7Z2mRhHEaD?cluster=devnet) |
| A finished example circle | [`HgDtRG6Yo9UoyQpPDCxnF2d35nxBJjyLE4MXQu1bxkX9`](https://explorer.solana.com/address/HgDtRG6Yo9UoyQpPDCxnF2d35nxBJjyLE4MXQu1bxkX9?cluster=devnet) (4 members, one missed a round, everyone ended exactly whole) |

The IDL is published on-chain, so the explorer shows readable instruction names (`Contribute`, `Payout`, `Claim Deposit`).

## How a circle works

1. **Create.** Someone picks the contribution per round, the number of members (2 to 6), the round length and the deposit. This creates a `Circle` account and a vault, a token account owned by the circle's PDA.
2. **Join.** Each member locks the deposit in the vault. Seats are numbered in join order, and that is the order in which members receive the pot. When the last seat fills, the circle starts.
3. **Pay.** Every round, each member contributes. A round is *due* when everyone has paid, or when the round length has passed.
4. **Pay out.** **Anyone** can trigger the payout once a round is due. The member in that round's seat receives the pot. If someone didn't pay, **their deposit covers their share**, so the recipient still gets the full pot. The next round starts immediately.
5. **Claim.** After the last round, each member reclaims what is left of their deposit.

Until the circle is full, any member can **leave** and get their deposit back, so nobody can be stranded in a circle that never fills.

```
 Open ──(last seat fills)──▶ Active ──(round 1 … n paid out)──▶ Completed ──▶ members claim deposits
   ▲                            │
   └── members may leave        └── anyone may pay out a due round
```

![A circle mid-round where one member missed their payment after the deadline](docs/images/circle-missed.png)

*A round past its deadline: seat 1 holds the coin (receives the pot), seat 2 is marked missed, seats 3 and 4 paid. Paying out now covers seat 2's share from their deposit.*

### The deposit decides how protected a circle is

A member can miss at most `members − 1` payments that matter, because their own turn is free. So:

- **Deposit = contribution × (members − 1)** is a **full guarantee**: whatever a member does, nobody else can lose a token, and the defaulter can't profit. The create form pre-fills this.
- A **smaller deposit** (the program only requires one contribution) locks less money but covers fewer missed payments. The UI shows "Covers *k* of *n − 1* missed payments" so everyone sees the exposure *before* joining.

We deliberately did **not** force the full deposit on-chain. A fully collateralised circle gives the first recipient no extra cash at all, which removes the reason people use circles in the first place. The creator chooses, and the circle shows the choice openly.

## Screenshots

| Create a circle | A live round | Finished |
|---|---|---|
| ![](docs/images/new-circle.png) | ![](docs/images/circle-active.png) | ![](docs/images/circle-finished.png) |

## What's in the repo

```
programs/funds_circle/     Anchor program (Rust): state, errors, 6 instructions, 42 LiteSVM tests
app/                       Next.js web app: wallet connect, create/join/pay/pay out/claim, test-token faucet
scripts/                   Devnet tooling: deploy, test mint, full-cycle demo, bot teammates, end-to-end UI test
docs/                      Design plan, demo script, deployment notes, screenshots
deployments.json           Program id and test mint on devnet
```

**Program (`programs/funds_circle`)** has two account types, `Circle` and `Member`, and a PDA-owned token vault:

| Instruction | What it does |
|---|---|
| `create_circle` | Creates the circle and its vault. Validates 2–6 members, a positive contribution, a deposit of at least one contribution, and a round length between 30 seconds and 90 days. |
| `join_circle` | Locks the deposit, assigns the next seat, starts the circle when full. |
| `leave_circle` | While open: refunds the deposit; the newest member takes the vacated seat so seats stay dense. |
| `contribute` | Pays one contribution for the current round (once per round). |
| `payout` | Permissionless. Requires every member account (each verified as a genuine member PDA of this circle, none missing or repeated). Pays the round's recipient; covers missed shares from deposits; advances the round. |
| `claim_deposit` | After completion: returns the remaining deposit. |

PDA seeds: circle `["circle", creator, id]`, vault `["vault", circle]`, member `["member", circle, wallet]`.

## Run it

**Prerequisites:** Rust, Solana CLI 4.x, Anchor 1.2.2, Node 24, pnpm 11.

```bash
# Program: build and run the 42 tests
anchor build && cargo test

# Web app
cd app && pnpm install && pnpm dev        # http://localhost:3000
pnpm test                                  # 131 unit tests
pnpm test:chain                            # 14 tests against the deployed devnet program

# Devnet tooling
cd scripts && pnpm install
./node_modules/.bin/tsx demo-cycle.ts      # a whole cycle, with one missed payment
```

To try the app you need a wallet on **devnet** (Phantom, Solflare or Backpack) with a little devnet SOL for fees. The app has a **Get test tokens** button, which mints 1,000 test tokens to your wallet.

## How it was checked

- **42 Rust tests** (LiteSVM, with the clock warped to test deadlines) cover each instruction, boundary parameters, double payouts, wrong recipient or mint, omitted or duplicated member accounts, deposits running out without underflow, and a full 4-member cycle that conserves every token.
- **An independent review of the program** found three real problems, all fixed with a failing test first: an unbounded round length could lock funds forever, an unpaid recipient's own share was wrongly charged to their deposit (which broke the full-guarantee claim), and a stranger joining an open circle could strand an earlier member's deposit.
- **131 unit tests** in the app (including PDA derivation checked against the Solana CLI's own answers) and **14 integration tests** that drive the app's transaction code against the deployed program.
- **An end-to-end browser test** (`scripts/e2e-ui.ts`) drives the real UI in headless Chrome with two stand-in wallets: connect, get tokens, create a circle, join, pay, pay out, claim. Both wallets end exactly where they started.

## Honest limits

- **Devnet only, test tokens only.** This hasn't been formally audited and isn't for real money.
- **Payout order is join order.** There's no on-chain randomness in this version.
- **A small deposit gives partial protection.** See "The deposit decides how protected a circle is". The UI shows the exposure, but the program lets a creator choose a smaller deposit.
- **Contributions are accepted until the payout runs**, including after the deadline, so a late payer who pays before anyone triggers the payout avoids the deposit charge.
- **Anyone can join an open circle.** There's no invite list yet, which is also why members may leave while it's open.
- **The public devnet RPC is rate-limited.** The app throttles and retries, and re-reads after each action. A keyed RPC is more reliable.

## What was built during the hackathon

Everything in this repository was built from scratch during the Dev3pack Global Hackathon (27–29 November 2026): the program, its tests, the app, the faucet, and the tooling. Nothing was brought in from an earlier project.

## License

[MIT](LICENSE)
