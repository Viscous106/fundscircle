// Confirms transactions by asking for their status, never by listening on a websocket.
// web3.js' own confirmTransaction subscribes over a websocket; the free public devnet RPC often refuses that (429), and then
// the wait runs out and a transaction that actually landed is reported as failed. Polling uses ordinary requests, which
// the app already spaces out and retries (lib/rpc.ts).
import type { Commitment, Connection, RpcResponseAndContext, SignatureResult } from "@solana/web3.js";

const RANK = { processed: 0, confirmed: 1, finalized: 2 } as const;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function pollConfirmation(
  connection: Pick<Connection, "getSignatureStatuses">,
  signature: string,
  commitment: Commitment = "confirmed",
  { intervalMs = 1_500, timeoutMs = 45_000 } = {},
): Promise<RpcResponseAndContext<SignatureResult>> {
  const need = commitment === "finalized" ? RANK.finalized : commitment === "processed" ? RANK.processed : RANK.confirmed;
  const started = Date.now();
  for (;;) {
    try {
      const { context, value } = await connection.getSignatureStatuses([signature]);
      const status = value[0];
      if (status?.err) return { context, value: { err: status.err } };
      if (status?.confirmationStatus && RANK[status.confirmationStatus] >= need) return { context, value: { err: null } };
    } catch {
      // A rate-limited or flaky read says nothing about the transaction: look again.
    }
    if (Date.now() - started >= timeoutMs) {
      // Anchor resends the same signed transaction when it sees this name, which is safe (same signature, lands once).
      const error = new Error(`Transaction ${signature} was not confirmed in ${timeoutMs / 1000} seconds`);
      error.name = "TimeoutError";
      throw error;
    }
    await sleep(intervalMs);
  }
}

/** The same connection, except confirmTransaction polls instead of using a websocket. */
export function withPollingConfirmation(connection: Connection): Connection {
  return new Proxy(connection, {
    get(target, prop) {
      if (prop === "confirmTransaction") {
        return (arg: string | { signature: string }, commitment?: Commitment) =>
          pollConfirmation(target, typeof arg === "string" ? arg : arg.signature, commitment);
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
