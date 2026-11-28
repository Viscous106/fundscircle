# Demo video script (under 3:00, aim for 2:30)

The hackathon rule is strict: **videos over 3 minutes are disqualified.** Rehearse to 2:30. Show the product working, not slides.

## Before recording (about 10 minutes)

1. Wallet: Phantom (or Solflare/Backpack) set to **Devnet**, with ~0.1 devnet SOL. Use a wallet you don't mind showing the address of.
2. App: the live Vercel URL (or `cd app && pnpm dev`). Set `NEXT_PUBLIC_LIST_SINCE_MS` to now so the home list shows only your demo circles.
3. Bots (they play the other members; they're funded from `.keys/deployer.json`, so run them on your machine):
   ```bash
   cd scripts
   ./node_modules/.bin/tsx bot-member.ts <circle-address> --name Asha
   ./node_modules/.bin/tsx bot-member.ts <circle-address> --name Bayo
   ./node_modules/.bin/tsx bot-member.ts <circle-address> --name Dara --skip-round 2
   ```
   Start them **one at a time, a few seconds apart**, so seats fill in a known order. They join, then pay every round automatically. Dara skips round 2 on purpose.
4. Browser: 1440×900 window, one tab, bookmarks bar hidden, zoom 100%. Screen recorder of your choice (OBS, or `wf-recorder` on Hyprland).
5. Do one full dry run first. A 30-second round is the shortest the program allows, and the missed-payment beat needs one full deadline to pass.

## The 2:30 script

| Time | On screen | Say |
|---|---|---|
| 0:00 | Home page, hero ring | "In India it's a chit fund, in Nigeria it's ajo, in Mexico a tanda: a group saves by taking turns. Everyone pays in, one person takes the pot. It runs on trust, and it breaks when someone disappears with the money." |
| 0:20 | Click **Start a circle** | "fundsCircle puts the pot in a Solana program. Four members, 100 tokens each, 30-second rounds for this demo." |
| 0:35 | Form: deposit pre-filled at 300, **Full guarantee** badge | "The deposit is each member's guarantee. At 300, three times the contribution, it covers every payment someone could miss." Click **Create circle**. |
| 0:55 | Circle page. Bots join (ring fills); then you press **Join this circle** | "Members lock their deposit in the vault. Nobody can touch it except the program." |
| 1:15 | Round 1: pay, then **Pay out round 1** | "Everyone pays, and anyone can pay out. Seat 1 receives 400." Show the ring moving on. |
| 1:40 | Round 2: all pay except Dara. Ring shows **Missed** after the timer ends | "Now Dara misses a payment." |
| 1:55 | Press **Pay out round 2** | "The deadline passed, so anyone can pay out. Dara's deposit covers her share, and the recipient still gets the full 400." Point at Dara's **deposit left: 200**. |
| 2:10 | Open the finished example circle `HgDt…` | "At the end everyone claims what's left of their deposit, and every member ends exactly whole: the one who missed a payment paid for it from their own deposit, and nobody else lost anything." |
| 2:25 | Explorer: the program page, then the README | "Six instructions, 42 tests, an independent security review, all open source. Built during the Dev3pack hackathon." |

**Tips**
- Cut the dead air with a jump cut while the 30-second timer runs, or talk through the deposit idea while it counts down.
- Don't show the faucet, the wallet popups in detail, or any key material.
- If the public RPC is slow, wait; the app re-reads after every action.

## Fallback takes

- If the live round misbehaves, record the terminal instead: `cd scripts && ./node_modules/.bin/tsx demo-cycle.ts` runs a whole cycle with a missed payment and prints explorer links (about 2 minutes).
- Keep one circle pre-staged one round from completion as a backup take.
