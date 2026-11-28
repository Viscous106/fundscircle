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

/** RPC + the funded payer (default: the project-local deployer keypair). */
export function getEnv() {
  const url = process.env.RPC_URL ?? "https://api.devnet.solana.com";
  const connection = new Connection(url, "confirmed");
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
