// Leaves two real circles on-chain in live states, so the app has something to show besides finished circles:
//   an OPEN circle (2 of 4 seats taken) and an ACTIVE circle mid-round (seat 1 receives, seats 2-3 paid, seat 4 waiting).
//   RPC_URL=... ./node_modules/.bin/tsx seed-states.ts
import { BN } from "@anchor-lang/core";
import { TOKEN_PROGRAM_ID, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { TOKEN, circlePda, getEnv, getProgram, memberPda, mintAuthorityFor, readDeployments, vaultPda } from "./lib.js";

const N = 4;
const CONTRIBUTION = 100n * BigInt(TOKEN);
const DEPOSIT = CONTRIBUTION * BigInt(N - 1);
const ROUND_SECS = 3600; // long, so the countdown ring stays visible
const { connection, payer } = getEnv();
const mint = new PublicKey(readDeployments().mint!);
const payerProgram = getProgram(connection, payer);
const programId = payerProgram.programId;
const common = { tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId };

const players = Array.from({ length: N }, () => Keypair.generate());
const fund = new Transaction();
for (const p of players) {
  fund.add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: p.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL }));
}
await sendAndConfirmTransaction(connection, fund, [payer]);
const mintAuthority = await mintAuthorityFor(connection, mint, payer);
const tokenAccounts: PublicKey[] = [];
for (const p of players) {
  const ata = await getOrCreateAssociatedTokenAccount(connection, payer, mint, p.publicKey);
  await mintTo(connection, payer, mint, ata.address, mintAuthority, 1000n * BigInt(TOKEN));
  tokenAccounts.push(ata.address);
}
const programs = players.map((p) => getProgram(connection, p));

async function create(id: bigint) {
  const circle = circlePda(programId, payer.publicKey, id);
  const vault = vaultPda(programId, circle);
  await payerProgram.methods
    .createCircle(new BN(id.toString()), new BN(CONTRIBUTION.toString()), new BN(DEPOSIT.toString()), N, new BN(ROUND_SECS))
    .accounts({ creator: payer.publicKey, mint, circle, vault, ...common })
    .rpc();
  return { circle, vault };
}

async function join(circle: PublicKey, vault: PublicKey, i: number) {
  await programs[i].methods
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
}

const base = BigInt(Date.now());

// 1. Open circle: two of four seats taken.
const open = await create(base);
await join(open.circle, open.vault, 0);
await join(open.circle, open.vault, 1);
console.log(`Open circle   (2 of 4 joined): ${open.circle.toBase58()}`);

// 2. Active circle: everyone joined; seats 2 and 3 have paid round 1, seat 4 has not; seat 1 receives.
const active = await create(base + 1n);
for (let i = 0; i < N; i++) await join(active.circle, active.vault, i);
for (const i of [1, 2]) {
  await programs[i].methods
    .contribute()
    .accounts({
      wallet: players[i].publicKey,
      circle: active.circle,
      member: memberPda(programId, active.circle, players[i].publicKey),
      vault: active.vault,
      memberToken: tokenAccounts[i],
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();
}
console.log(`Active circle (round 1, 2 paid): ${active.circle.toBase58()}`);
