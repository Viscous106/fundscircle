// Test-token faucet logic (no Node-only imports, so it can be tested anywhere). The key never lives here:
// the API route loads it from the server environment.
import {
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";
import { type Connection, type Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";

const UNIT = 1_000_000n;
export const FAUCET_AMOUNT = 1_000n * UNIT;
/** A wallet already holding this much gets nothing more: that is the main brake on abuse. */
export const FAUCET_TOP_UP_BELOW = 500n * UNIT;

export const shouldMint = (balance: bigint) => balance < FAUCET_TOP_UP_BELOW;

/** Devnet SOL pays rent and fees. A visitor with none can't do anything, so the faucet sends a little too. */
export const SOL_DRIP_LAMPORTS = 10_000_000; // 0.01 SOL: a whole circle measured 0.0038 SOL for the busiest wallet
export const SOL_TOP_UP_BELOW = 5_000_000; // 0.005 SOL: enough for one whole circle
export const FAUCET_SOL_RESERVE = 10_000_000; // the faucet keeps this much to pay for token accounts it opens

export type SolPlan = "send" | "has-enough" | "faucet-empty";

export function planSolDrip(walletLamports: number, faucetLamports: number): SolPlan {
  if (walletLamports >= SOL_TOP_UP_BELOW) return "has-enough";
  if (faucetLamports < SOL_DRIP_LAMPORTS + FAUCET_SOL_RESERVE) return "faucet-empty";
  return "send";
}

/** What a wallet is missing. Balances still loading count as "not missing" so the UI doesn't flash a warning. */
export const needsFunds = (tokens: bigint | undefined, lamports: number | undefined) => ({
  tokens: tokens !== undefined && shouldMint(tokens),
  sol: lamports !== undefined && lamports < SOL_TOP_UP_BELOW,
});

export function formatSol(lamports: number): string {
  if (lamports <= 0) return "0";
  const sol = lamports / 1_000_000_000;
  if (sol < 0.001) return "<0.001";
  return Number(sol.toFixed(3)).toString();
}

export function parseWallet(value: unknown): PublicKey | null {
  if (typeof value !== "string" || value.length < 32) return null;
  try {
    return new PublicKey(value);
  } catch {
    return null;
  }
}

export type FaucetResult = { minted: boolean; balance: bigint; signature?: string };
export type SolResult = SolPlan | "failed";

/** Send `wallet` a small amount of devnet SOL if it is nearly empty. Never throws: tokens matter more than SOL. */
export async function requestSol(connection: Connection, faucet: Keypair, wallet: PublicKey): Promise<SolResult> {
  try {
    const [have, faucetHas] = await Promise.all([connection.getBalance(wallet), connection.getBalance(faucet.publicKey)]);
    const plan = planSolDrip(have, faucetHas);
    if (plan !== "send") return plan;
    const tx = new Transaction().add(
      SystemProgram.transfer({ fromPubkey: faucet.publicKey, toPubkey: wallet, lamports: SOL_DRIP_LAMPORTS }),
    );
    await sendAndConfirmTransaction(connection, tx, [faucet]);
    return "send";
  } catch {
    return "failed";
  }
}

/** Make sure `wallet` has a token account for `mint` and, if it is running low, mint it FAUCET_AMOUNT. */
export async function requestTokens(
  connection: Connection,
  faucet: Keypair,
  mint: PublicKey,
  wallet: PublicKey,
): Promise<FaucetResult> {
  const account = await getOrCreateAssociatedTokenAccount(connection, faucet, mint, wallet);
  if (!shouldMint(account.amount)) return { minted: false, balance: account.amount };
  const signature = await mintTo(connection, faucet, mint, account.address, faucet, FAUCET_AMOUNT);
  return { minted: true, balance: account.amount + FAUCET_AMOUNT, signature };
}

/** Sliding-window limiter, per key. In-memory: good enough as a brake, not a guarantee, on serverless. */
export function createLimiter({ max, windowMs }: { max: number; windowMs: number }) {
  const hits = new Map<string, number[]>();
  return {
    hit(key: string, now: number): boolean {
      for (const [k, times] of hits) {
        const recent = times.filter((t) => now - t < windowMs);
        if (recent.length === 0) hits.delete(k);
        else hits.set(k, recent);
      }
      const times = hits.get(key) ?? [];
      if (times.length >= max) return false;
      hits.set(key, [...times, now]);
      return true;
    },
    size: () => hits.size,
  };
}
