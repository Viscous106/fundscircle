// A teammate for solo demos. Joins a circle with a fresh, funded wallet and keeps paying each round.
//   ./node_modules/.bin/tsx bot-member.ts <circle> [--name Dara] [--skip-round 2] [--auto-payout]
//   --skip-round N   do not pay round N (1-based): stages a missed payment covered by this bot's deposit
//   --auto-payout    also pay rounds out as soon as they are due (otherwise leave that button to the human)
// Run it several times to fill several seats. Exits after claiming its deposit once the circle is finished.
import { TOKEN_PROGRAM_ID, getAccount, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { TOKEN, getEnv, getProgram, memberPda, mintAuthorityFor, readDeployments, sleep, vaultPda } from "./lib.js";

const circleArg = process.argv[2];
if (!circleArg || circleArg.startsWith("--")) {
  console.error("usage: bot-member.ts <circle> [--name NAME] [--skip-round N] [--auto-payout]");
  process.exit(1);
}
const flag = (name: string) => process.argv.includes(`--${name}`);
const value = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const name = value("name", `bot-${Math.floor(Math.random() * 900 + 100)}`);
const skipRound = Number(value("skip-round", "0"));
const autoPayout = flag("auto-payout");

const { connection, payer } = getEnv();
const mint = new PublicKey(readDeployments().mint!);
const circle = new PublicKey(circleArg);
const bot = Keypair.generate();
const program = getProgram(connection, bot);
const programId = program.programId;
const say = (s: string) => console.log(`[${name}] ${s}`);
const accounts = program.account as any;

type CircleAcc = { status: Record<string, unknown>; maxMembers: number; memberCount: number; currentRound: number; roundStart: { toString(): string }; roundSecs: { toString(): string }; deposit: { toString(): string } };
const fetchCircle = async (): Promise<CircleAcc> => accounts.circle.fetch(circle);
const statusOf = (c: CircleAcc) => Object.keys(c.status)[0];

const first = await fetchCircle();
if (statusOf(first) !== "open") throw new Error(`Circle is ${statusOf(first)}, not open: nothing to join.`);

// Fund the bot: SOL for fees and rent, test tokens for the deposit and contributions.
await sendAndConfirmTransaction(
  connection,
  new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: bot.publicKey, lamports: 0.005 * LAMPORTS_PER_SOL })),
  [payer],
);
const token = await getOrCreateAssociatedTokenAccount(connection, payer, mint, bot.publicKey);
await mintTo(connection, payer, mint, token.address, await mintAuthorityFor(connection, mint, payer), 1000n * BigInt(TOKEN));

const common = {
  wallet: bot.publicKey,
  circle,
  member: memberPda(programId, circle, bot.publicKey),
  vault: vaultPda(programId, circle),
  memberToken: token.address,
  tokenProgram: TOKEN_PROGRAM_ID,
};
for (let attempt = 1; ; attempt++) {
  try {
    await program.methods.joinCircle().accounts({ ...common, systemProgram: SystemProgram.programId }).rpc();
    break;
  } catch (e) {
    // The public RPC can simulate on a node that has not seen the blockhash yet; nothing was sent, so retry.
    if (attempt >= 4 || !/blockhash not found/i.test(String(e))) throw e;
    await sleep(1500);
  }
}
say(`joined ${circle.toBase58()} with wallet ${bot.publicKey.toBase58()}`);

const members = async () => (await accounts.member.all([{ memcmp: { offset: 8, bytes: circle.toBase58() } }])) as { publicKey: PublicKey; account: { index: number; paidMask: number; depositLeft: { toString(): string }; wallet: PublicKey } }[];
const attempt = async (what: string, fn: () => Promise<unknown>) => {
  try {
    await fn();
    say(what);
    return true;
  } catch (e) {
    const m = String((e as Error).message ?? e);
    if (!/RoundNotOver|AlreadyPaid/.test(m)) say(`${what} failed: ${m.slice(0, 120)}`);
    return false;
  }
};

const announcedSkip = new Set<number>();
const give = Date.now() + 20 * 60 * 1000;
while (Date.now() < give) {
  const c = await fetchCircle();
  const status = statusOf(c);

  if (status === "completed") {
    const mine = (await members()).find((m) => m.account.wallet.equals(bot.publicKey));
    if (mine && BigInt(mine.account.depositLeft.toString()) > 0n) {
      await attempt(`claimed ${Number(mine.account.depositLeft.toString()) / TOKEN} tokens of deposit back`, () =>
        program.methods.claimDeposit().accounts(common).rpc(),
      );
    }
    const balance = (await getAccount(connection, token.address)).amount;
    say(`circle finished. Final balance ${Number(balance) / TOKEN} tokens. Done.`);
    break;
  }

  if (status === "active") {
    const round = c.currentRound;
    const all = await members();
    const mine = all.find((m) => m.account.wallet.equals(bot.publicKey))!;
    const paid = ((mine.account.paidMask >> round) & 1) === 1;
    if (!paid && round + 1 === skipRound) {
      if (!announcedSkip.has(round)) {
        say(`skipping round ${round + 1} on purpose`);
        announcedSkip.add(round);
      }
    } else if (!paid) {
      await attempt(`paid for round ${round + 1}`, () => program.methods.contribute().accounts(common).rpc());
    }

    if (autoPayout && all.length === c.maxMembers) {
      const everyonePaid = all.every((m) => ((m.account.paidMask >> round) & 1) === 1);
      const due = Date.now() / 1000 >= Number(c.roundStart.toString()) + Number(c.roundSecs.toString());
      const recipient = all.find((m) => m.account.index === round);
      if ((everyonePaid || due) && recipient) {
        await attempt(`paid out round ${round + 1}`, async () => {
          await program.methods
            .payout()
            .accounts({
              payer: bot.publicKey,
              circle,
              vault: vaultPda(programId, circle),
              recipientToken: (await getOrCreateAssociatedTokenAccount(connection, payer, mint, recipient.account.wallet)).address,
              tokenProgram: TOKEN_PROGRAM_ID,
            })
            .remainingAccounts(all.map((m) => ({ pubkey: m.publicKey, isWritable: true, isSigner: false })))
            .rpc();
        });
      }
    }
  }
  await sleep(3000);
}
