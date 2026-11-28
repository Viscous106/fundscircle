// Creates the 6-decimal test token used by the demo and the app, and records it in deployments.json.
//   RPC_URL=... pnpm tsx create-test-mint.ts
import { createMint } from "@solana/spl-token";
import fs from "node:fs";
import { DECIMALS, DEPLOYMENTS_PATH, getEnv, getProgram, readDeployments, writeDeployments } from "./lib.js";

const { url, connection, payer } = getEnv();
const programId = getProgram(connection, payer).programId.toBase58();

const existing = fs.existsSync(DEPLOYMENTS_PATH) ? readDeployments() : undefined;
if (existing?.mint && existing.rpc === url) {
  console.log(`Mint already recorded for ${url}: ${existing.mint}`);
  process.exit(0);
}

const mint = await createMint(connection, payer, payer.publicKey, null, DECIMALS);
writeDeployments({ rpc: url, programId, mint: mint.toBase58(), decimals: DECIMALS });
console.log(`Created test mint ${mint.toBase58()} (mint authority: ${payer.publicKey.toBase58()})`);
console.log(`Wrote ${DEPLOYMENTS_PATH}`);
