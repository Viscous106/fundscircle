// Runs a whole fundsCircle cycle on-chain: 4 members, deposit = full guarantee (3 x contribution),
// one member skips round 1 and their deposit covers it, everyone is made whole at the end.
//   RPC_URL=... pnpm tsx demo-cycle.ts        (ROUND_SECS=30 by default; the on-chain minimum)
import { BN } from "@anchor-lang/core";
import {
  TOKEN_PROGRAM_ID,
  getAccount,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import {
  TOKEN,
  circlePda,
  explorerTx,
  getEnv,
  getProgram,
  memberPda,
  mintAuthorityFor,
  readDeployments,
  sleep,
  vaultPda,
} from "./lib.js";

const N = 4;
const CONTRIBUTION = 100n * BigInt(TOKEN);
const DEPOSIT = CONTRIBUTION * BigInt(N - 1); // full-guarantee deposit (Option B default)
const START = 1000n * BigInt(TOKEN);
const ROUND_SECS = Number(process.env.ROUND_SECS ?? 30);
const NAMES = ["Asha", "Bayo", "Chen", "Dara"];
const DEFAULTER = 3; // Dara skips round 1
const DEFAULT_ROUND = 1;

const { url, connection, payer } = getEnv();
const dep = readDeployments();
const mint = new PublicKey(dep.mint!);
const tokens = (n: bigint) => (Number(n) / TOKEN).toFixed(2).replace(/\.00$/, "");
const log = (s: string) => console.log(s);
const link = (sig: string) => `   ${explorerTx(url, sig)}`;

const payerProgram = getProgram(connection, payer);
const programId = payerProgram.programId;

log(`fundsCircle demo on ${url}`);
log(`program ${programId.toBase58()}  mint ${mint.toBase58()}`);
log(`${N} members, contribution ${tokens(CONTRIBUTION)}, deposit ${tokens(DEPOSIT)} (covers ${N - 1} of ${N - 1} missed payments), rounds of ${ROUND_SECS}s\n`);

// --- members: fresh wallets with SOL for fees and test tokens ---------------------------------
const players = NAMES.map(() => Keypair.generate());
const fund = new Transaction();
for (const p of players) {
  fund.add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: p.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL }));
}
await sendAndConfirmTransaction(connection, fund, [payer]);
const mintAuthority = await mintAuthorityFor(connection, mint, payer);
const tokenAccounts: PublicKey[] = [];
for (const p of players) {
  const ata = await getOrCreateAssociatedTokenAccount(connection, payer, mint, p.publicKey);
  await mintTo(connection, payer, mint, ata.address, mintAuthority, START);
  tokenAccounts.push(ata.address);
}
const programs = players.map((p) => getProgram(connection, p));
const balance = async (i: number) => (await getAccount(connection, tokenAccounts[i])).amount;

// --- create the circle -------------------------------------------------------------------------
const circleId = BigInt(Date.now());
const circle = circlePda(programId, payer.publicKey, circleId);
const vault = vaultPda(programId, circle);
const common = { tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId };

let sig = await payerProgram.methods
  .createCircle(new BN(circleId.toString()), new BN(CONTRIBUTION.toString()), new BN(DEPOSIT.toString()), N, new BN(ROUND_SECS))
  .accounts({ creator: payer.publicKey, mint, circle, vault, ...common })
  .rpc();
log(`1. Circle created ${circle.toBase58()}`);
log(link(sig));

// --- everyone joins (deposit locked in the vault) ---------------------------------------------
for (let i = 0; i < N; i++) {
  sig = await programs[i].methods
    .joinCircle()
    .accounts({
      wallet: players[i].publicKey,
      circle,
      member: memberPda(programId, circle, players[i].publicKey),
      vault,
      memberToken: tokenAccounts[i],
      ...common,
    })
    .rpc();
  log(`2. ${NAMES[i]} joined (slot ${i}), deposit ${tokens(DEPOSIT)} locked`);
}
const state = async () => {
  const c: any = await (payerProgram.account as any).circle.fetch(circle);
  return `round ${c.currentRound}/${N}, status ${Object.keys(c.status)[0]}`;
};
log(`   circle is now: ${await state()}\n`);

// --- rounds ------------------------------------------------------------------------------------
const memberKeys = players.map((p) => memberPda(programId, circle, p.publicKey));
for (let round = 0; round < N; round++) {
  const payers = players.map((_, i) => i).filter((i) => !(round === DEFAULT_ROUND && i === DEFAULTER));
  for (const i of payers) {
    await programs[i].methods
      .contribute()
      .accounts({ wallet: players[i].publicKey, circle, member: memberKeys[i], vault, memberToken: tokenAccounts[i], tokenProgram: TOKEN_PROGRAM_ID })
      .rpc();
  }
  log(`Round ${round}: ${payers.map((i) => NAMES[i]).join(", ")} contributed ${tokens(CONTRIBUTION)} each`);
  if (round === DEFAULT_ROUND) {
    log(`   ${NAMES[DEFAULTER]} did NOT pay. Waiting ${ROUND_SECS}s for the round deadline...`);
    await sleep((ROUND_SECS + 3) * 1000);
  }

  const recipient = round;
  const before = await balance(recipient);
  let attempt = 0;
  for (;;) {
    try {
      sig = await payerProgram.methods
        .payout()
        .accounts({ payer: payer.publicKey, circle, vault, recipientToken: tokenAccounts[recipient], tokenProgram: TOKEN_PROGRAM_ID })
        .remainingAccounts(memberKeys.map((pubkey) => ({ pubkey, isWritable: true, isSigner: false })))
        .rpc();
      break;
    } catch (e: any) {
      if (String(e).includes("RoundNotOver") && ++attempt < 8) {
        await sleep(3000); // cluster clock a touch behind wall clock
        continue;
      }
      throw e;
    }
  }
  const got = (await balance(recipient)) - before;
  log(`   Payout -> ${NAMES[recipient]} received ${tokens(got)} (full pot = ${tokens(CONTRIBUTION * BigInt(N))})${round === DEFAULT_ROUND ? "  <- covered by Dara's deposit" : ""}`);
  log(link(sig));
  if (got !== CONTRIBUTION * BigInt(N)) throw new Error(`round ${round}: recipient got ${tokens(got)}, expected a full pot`);
}
log(`\nCircle is now: ${await state()}\n`);

// --- everyone claims their remaining deposit --------------------------------------------------
for (let i = 0; i < N; i++) {
  const m: any = await (payerProgram.account as any).member.fetch(memberKeys[i]);
  const left = BigInt(m.depositLeft.toString());
  await programs[i].methods
    .claimDeposit()
    .accounts({ wallet: players[i].publicKey, circle, member: memberKeys[i], vault, memberToken: tokenAccounts[i], tokenProgram: TOKEN_PROGRAM_ID })
    .rpc();
  log(`Claim: ${NAMES[i]} got back ${tokens(left)} of the ${tokens(DEPOSIT)} deposit${i === DEFAULTER ? "  (the rest paid their missed share)" : ""}`);
}

// --- the point of the whole thing: nobody lost anything --------------------------------------
log("\nFinal balances:");
let ok = (await getAccount(connection, vault)).amount === 0n;
for (let i = 0; i < N; i++) {
  const b = await balance(i);
  ok &&= b === START;
  log(`   ${NAMES[i].padEnd(5)} ${tokens(b)} (started with ${tokens(START)})`);
}
log(`   vault ${tokens((await getAccount(connection, vault)).amount)}`);
if (!ok) throw new Error("conservation check failed");
log("\nOK: every member ended exactly whole, including the one who skipped a round.");
