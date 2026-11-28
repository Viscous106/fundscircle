// One-time setup: makes a dedicated, low-privilege faucet key the test token's mint authority, so the deployer
// key (the program's upgrade authority) never has to live on a web server. Idempotent.
//   RPC_URL=... ./node_modules/.bin/tsx set-faucet-authority.ts
import { AuthorityType, getMint, setAuthority } from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import fs from "node:fs";
import path from "node:path";
import { ROOT, getEnv, loadKeypair, readDeployments } from "./lib.js";

const { connection, payer } = getEnv();
const mint = new PublicKey(readDeployments().mint!);
const file = path.join(ROOT, ".keys/faucet.json");

let faucet: Keypair;
if (fs.existsSync(file)) {
  faucet = loadKeypair(file);
  console.log(`Using existing faucet key ${faucet.publicKey.toBase58()}`);
} else {
  faucet = Keypair.generate();
  fs.writeFileSync(file, JSON.stringify(Array.from(faucet.secretKey)), { mode: 0o600 });
  console.log(`Created faucet key ${faucet.publicKey.toBase58()} -> .keys/faucet.json (gitignored)`);
}

// The faucet pays fees and the rent for each visitor's token account (~0.002 SOL each).
const lamports = await connection.getBalance(faucet.publicKey);
if (lamports < 0.3 * LAMPORTS_PER_SOL) {
  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: faucet.publicKey, lamports: 0.5 * LAMPORTS_PER_SOL }),
  );
  await sendAndConfirmTransaction(connection, tx, [payer]);
  console.log("Funded the faucet with 0.5 SOL");
}

const current = (await getMint(connection, mint)).mintAuthority;
if (current?.equals(faucet.publicKey)) {
  console.log("Mint authority is already the faucet key. Nothing to do.");
} else if (current?.equals(payer.publicKey)) {
  await setAuthority(connection, payer, mint, payer, AuthorityType.MintTokens, faucet.publicKey);
  console.log(`Mint authority moved from the deployer to the faucet key for ${mint.toBase58()}`);
} else {
  throw new Error(`Mint authority is ${current?.toBase58() ?? "none"}: neither the deployer nor the faucet key`);
}
