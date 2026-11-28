# Deploying the web app (Vercel)

The program is already deployed to devnet (`deployments.json`). Only the web app in `app/` needs hosting.

1. **Make the repository public** and push `main`.
2. On Vercel: **Add New → Project**, import the repo.
3. **Root Directory:** `app`. Framework preset: Next.js. Build/install commands: the defaults.
4. **Environment variables** (Production):

   | Name | Value | Notes |
   |---|---|---|
   | `FAUCET_SECRET_KEY` | the **contents** of `.keys/faucet.json` (a JSON array of 64 numbers) | **Required** for the "Get test tokens" button. Mark it *Sensitive*. This key can only mint the worthless devnet test token; it is **not** the program's upgrade authority. Never commit it or paste it anywhere public. |
   | `NEXT_PUBLIC_RPC_URL` | a keyed devnet RPC URL (Helius or QuickNode free tier) | Optional but recommended: the public endpoint rate-limits. |
   | `NEXT_PUBLIC_LIST_SINCE_MS` | unix milliseconds, e.g. the time you start recording | Optional: hides older test circles from the home list. `date +%s%3N` prints "now". |

   `NEXT_PUBLIC_PROGRAM_ID` and `NEXT_PUBLIC_MINT` default to the devnet deployment; set them only if you redeploy.
5. Deploy, then check on the live URL: the home page loads circles, **Get test tokens** works for a connected wallet, and one full circle completes.
6. Put the live URL in `README.md` (top) and in the dashboard's project form.

## If something goes wrong

| Symptom | Fix |
|---|---|
| Build fails on Vercel | Run `cd app && pnpm build` locally first; it passes here. Check the Vercel log for the pnpm version (`packageManager` pins pnpm 11.22.0). |
| "Get test tokens" says the faucet isn't set up | `FAUCET_SECRET_KEY` is missing or malformed. Paste the file contents exactly, brackets included. |
| Circles load slowly or show "Try again" | The public RPC is rate-limiting. Set `NEXT_PUBLIC_RPC_URL` to a keyed endpoint and redeploy. |
| A program bug is found after deployment | The program is upgradeable. Fix it, `anchor build`, then `anchor upgrade` with the deployer key (`.keys/deployer.json`). The program id doesn't change. Re-run `scripts/sync-idl.sh` and redeploy the app. |
| The faucet runs out of SOL | Send 0.5 SOL to the faucet address (`solana address -k .keys/faucet.json`); each new visitor's token account costs about 0.002 SOL. |
