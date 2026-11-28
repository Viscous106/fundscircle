// Creates a circle from the command line (as the deployer wallet) and prints its address and app link.
//   ./node_modules/.bin/tsx new-circle.ts [--contribution 100] [--members 4] [--secs 3600] [--deposit <tokens>]
// The deposit defaults to the full guarantee: contribution x (members - 1).
import { BN } from "@anchor-lang/core";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { TOKEN, circlePda, getEnv, getProgram, readDeployments, vaultPda } from "./lib.js";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const members = Number(arg("members", "4"));
const contribution = BigInt(Math.round(Number(arg("contribution", "100")) * TOKEN));
const deposit = BigInt(Math.round(Number(arg("deposit", String(Number(arg("contribution", "100")) * (members - 1))) ) * TOKEN));
const secs = Number(arg("secs", "3600"));

const { connection, payer } = getEnv();
const mint = new PublicKey(readDeployments().mint!);
const program = getProgram(connection, payer);
const id = BigInt(Date.now());
const circle = circlePda(program.programId, payer.publicKey, id);

await program.methods
  .createCircle(new BN(id.toString()), new BN(contribution.toString()), new BN(deposit.toString()), members, new BN(secs))
  .accounts({
    creator: payer.publicKey,
    mint,
    circle,
    vault: vaultPda(program.programId, circle),
    tokenProgram: TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  })
  .rpc();

console.log(`Created ${members}-member circle: ${circle.toBase58()}`);
console.log(`  ${Number(contribution) / TOKEN} tokens each round, deposit ${Number(deposit) / TOKEN}, rounds of ${secs}s`);
console.log(`  app: http://localhost:3000/circle/${circle.toBase58()}`);
