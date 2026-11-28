import { Connection, type ConnectionConfig } from "@solana/web3.js";
import { RPC_URL } from "@/lib/config";

// The free public devnet RPC rate-limits per method (HTTP 429). Space requests out and back off on 429.
// A 429 means the request was not processed, so retrying can never duplicate a transaction.
const MIN_GAP_MS = 250;
let lastRequestAt = 0;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const patientFetch: typeof fetch = async (input, init) => {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequestAt + MIN_GAP_MS - Date.now();
    lastRequestAt = Date.now() + Math.max(wait, 0);
    if (wait > 0) await sleep(wait);
    const res = await fetch(input, init);
    if (res.status !== 429 || attempt >= 10) return res;
    await sleep(Math.min(500 * 2 ** attempt, 6000) + Math.random() * 300);
  }
};

export const connectionConfig: ConnectionConfig = {
  commitment: "confirmed",
  disableRetryOnRateLimit: true,
  fetch: patientFetch,
};

export const createConnection = () => new Connection(RPC_URL, connectionConfig);
