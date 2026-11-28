// Test-token faucet logic (no Node-only imports, so it can be tested anywhere). The key never lives here:
// the API route loads it from the server environment.
import {
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";
import { type Connection, type Keypair, PublicKey } from "@solana/web3.js";

const UNIT = 1_000_000n;
export const FAUCET_AMOUNT = 1_000n * UNIT;
/** A wallet already holding this much gets nothing more: that is the main brake on abuse. */
export const FAUCET_TOP_UP_BELOW = 500n * UNIT;

export const shouldMint = (balance: bigint) => balance < FAUCET_TOP_UP_BELOW;

export function parseWallet(value: unknown): PublicKey | null {
  if (typeof value !== "string" || value.length < 32) return null;
  try {
    return new PublicKey(value);
  } catch {
    return null;
  }
}

export type FaucetResult = { minted: boolean; balance: bigint; signature?: string };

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
