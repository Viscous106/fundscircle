// Browser side of the test-token faucet: asks our own API route (which holds the key) to top a wallet up.
import type { SolResult } from "@/lib/faucet";

export type FaucetReply = { minted: boolean; balance: bigint; signature: string | null; sol: SolResult };

export async function requestFaucet(wallet: string): Promise<FaucetReply> {
  const res = await fetch("/api/faucet", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error ?? "The faucet didn't answer.");
  return { minted: !!body.minted, balance: BigInt(body.balance), signature: body.signature ?? null, sol: body.sol ?? "has-enough" };
}
