# Dashboard submission copy

Paste these into the project form at `app.dev3pack.xyz/hackathon/member/dashboard/project`. The form can be edited until the deadline, so submit a complete draft early and refine.

## Step 1: Submit project

| Field | Value |
|---|---|
| Project Name (max 50) | fundsCircle |
| One-liner (max 120) | A savings circle on Solana: the pot sits in a program, and a member's deposit covers any payment they miss. |
| Partner track | Opt in to **Best DeFi App on Solana**. Every project is in the main **Best App Overall** track automatically. Leave the sponsor tracks unticked: the project doesn't use Firecrawl, ElevenLabs, Pollar, Byte, Supabase or Seeker, and judges check qualification. |
| Category | DeFi |
| Vibecoded with NoahAI? | No |
| When did you build this? | I built this project during the hackathon |
| Smart contract / program address | `7HYXLtECnU5YvpWzgevR3DVaq7Wbjd1gG5SbR1nf5fod` (devnet) |
| Local hub | I'm submitting online (unless you are at a build station) |
| Tech stack | Rust, Anchor, TypeScript, React, Next.js, Tailwind CSS, Solana web3.js |

**Description** (max 300 words; this is 247):

Savings circles (chit funds in India, ajo in Nigeria, tandas in Mexico) let a group save together: every round everyone pays in, and one member takes the whole pot until everyone has had a turn. They run on trust, and they break when the organiser disappears with the money or a member who has already been paid stops contributing.

fundsCircle puts the pot in an on-chain escrow and the rules in a Solana program. Members join by locking a deposit in a vault owned by the circle's PDA. Each round they contribute; once everyone has paid or the round deadline passes, anyone can trigger the payout and the member whose turn it is receives the pot. If someone missed a payment, their own deposit covers their share, so the recipient still gets paid in full. At the end, members reclaim what is left of their deposit.

The deposit sets how protected a circle is: contribution x (members - 1) is a full guarantee, so nobody else can ever lose money. The app pre-fills it and shows every circle's coverage openly before anyone joins.

The Anchor program has six instructions and 42 LiteSVM tests. An independent review found three issues, all fixed test-first. The Next.js app lets people create, join, pay, pay out and claim with Phantom, Solflare or Backpack on devnet, and includes a test-token faucet. A browser end-to-end test drives the whole flow with two wallets.

Everything was built during the hackathon and is open source.

## Step 2: Images

Use the screenshots in `docs/images/` (they are real, from the running app):

1. `home.png`: the home page with a live ring
2. `circle-active.png`: a circle mid-round
3. `circle-missed.png`: a missed payment past its deadline (the key moment)
4. `circle-finished.png`: a finished circle where everyone is whole
5. `new-circle.png`: the create form with the full-guarantee deposit

## Step 3: Links and video

| Field | Value |
|---|---|
| Demo video (under 3 minutes) | _add the YouTube/Loom link_ |
| GitHub repository (public) | _add the repo URL_ |
| Live demo | _add the Vercel URL_ |

## Step 4: Team

Solo, or confirm your teammates.

## Step 5: Review and submit

Check before you press submit:

- [ ] Repository is **public** and the README shows the program address
- [ ] Video plays logged-out and is **under 3:00**
- [ ] Live demo loads, **Get test tokens** works, one full circle completes
- [ ] Program address matches the one in the README and on the explorer
- [ ] Every required field has a value; links open in a private window
