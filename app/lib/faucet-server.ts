// Server-only: loads the faucet key. Import this from route handlers only, never from client components.
import { Keypair } from "@solana/web3.js";
import fs from "node:fs";
import path from "node:path";

/**
 * The faucet key is a dedicated keypair that is the test token's mint authority and nothing else
 * (it is NOT the program's upgrade authority). Vercel: set FAUCET_SECRET_KEY to the JSON array of its 64 bytes.
 * Local dev: falls back to ../.keys/faucet.json.
 */
export function loadFaucetKeypair(): Keypair | null {
  const fromEnv = process.env.FAUCET_SECRET_KEY;
  if (fromEnv) {
    try {
      return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fromEnv)));
    } catch {
      return null; // malformed: report "not set up" rather than leak details
    }
  }
  const file = process.env.FAUCET_KEYPAIR_PATH ?? path.resolve(process.cwd(), "../.keys/faucet.json");
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
  } catch {
    return null;
  }
}
