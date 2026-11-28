import { AnchorProvider, Program, Wallet } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const IDL_PATH = path.join(ROOT, "target/idl/funds_circle.json");
export const DEPLOYMENTS_PATH = process.env.DEPLOYMENTS ?? path.join(ROOT, "deployments.json");
export const DECIMALS = 6;
export const TOKEN = 10 ** DECIMALS; // 1 whole token in base units

export type Deployments = { rpc: string; programId: string; mint?: string; decimals: number };

export function loadKeypair(file: string): Keypair {
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
}

/**
 * fetch that backs off and retries on HTTP 429. The free public devnet RPC rate-limits per method; a 429
 * means the request was not processed, so retrying is always safe (no duplicate transactions).
 */
let lastRequestAt = 0;
const MIN_GAP_MS = Number(process.env.RPC_MIN_GAP_MS ?? 300); // free devnet RPC: ~40 requests / 10 s per method

const patientFetch: typeof fetch = async (input, init) => {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequestAt + MIN_GAP_MS - Date.now();
    lastRequestAt = Date.now() + Math.max(wait, 0);
    if (wait > 0) await sleep(wait);
    const res = await fetch(input, init);
    if (res.status !== 429 || attempt >= 15) return res;
    await sleep(Math.min(500 * 2 ** attempt, 8000) + Math.random() * 300);
  }
};

/** RPC + the funded payer (default: the project-local deployer keypair). */
export function getEnv() {
  const url = process.env.RPC_URL ?? "https://api.devnet.solana.com";
  const connection = new Connection(url, {
    commitment: "confirmed",
    disableRetryOnRateLimit: true,
    fetch: patientFetch,
  });
  const payer = loadKeypair(process.env.KEYPAIR ?? path.join(ROOT, ".keys/deployer.json"));
  return { url, connection, payer };
}

export function readDeployments(): Deployments {
  return JSON.parse(fs.readFileSync(DEPLOYMENTS_PATH, "utf8"));
}

export function writeDeployments(d: Deployments) {
  fs.writeFileSync(DEPLOYMENTS_PATH, JSON.stringify(d, null, 2) + "\n");
}

export function getProgram(connection: Connection, signer: Keypair): Program {
  const provider = new AnchorProvider(connection, new Wallet(signer), { commitment: "confirmed" });
  const idl = JSON.parse(fs.readFileSync(IDL_PATH, "utf8"));
  return new Program(idl, provider);
}

const u64le = (n: bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(n);
  return b;
};

export const circlePda = (programId: PublicKey, creator: PublicKey, id: bigint) =>
  PublicKey.findProgramAddressSync([Buffer.from("circle"), creator.toBuffer(), u64le(id)], programId)[0];

export const vaultPda = (programId: PublicKey, circle: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("vault"), circle.toBuffer()], programId)[0];

export const memberPda = (programId: PublicKey, circle: PublicKey, wallet: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("member"), circle.toBuffer(), wallet.toBuffer()], programId)[0];

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function explorerTx(rpcUrl: string, sig: string): string {
  if (rpcUrl.includes("devnet")) return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
  if (rpcUrl.includes("127.0.0.1") || rpcUrl.includes("localhost")) return `(local) ${sig}`;
  return sig;
}

/**
 * The keypair that may mint the test token: the deployer on a fresh mint, or the dedicated faucet key once
 * set-faucet-authority.ts has moved the authority. Chosen by reading the mint, so it works on any cluster.
 */
export async function mintAuthorityFor(connection: Connection, mint: PublicKey, payer: Keypair): Promise<Keypair> {
  const { getMint } = await import("@solana/spl-token");
  const authority = (await getMint(connection, mint)).mintAuthority;
  if (authority?.equals(payer.publicKey)) return payer;
  const faucetFile = path.join(ROOT, ".keys/faucet.json");
  if (fs.existsSync(faucetFile)) {
    const faucet = loadKeypair(faucetFile);
    if (authority?.equals(faucet.publicKey)) return faucet;
  }
  throw new Error(`No local key matches the mint authority ${authority?.toBase58() ?? "(none)"}`);
}
