// End-to-end test of the app's own transaction code against the deployed devnet program (`pnpm test:chain`).
// Needs ../.keys/deployer.json (to fund test wallets) and ../.keys/faucet.json (the mint authority); skipped without them.
import { Wallet } from "@anchor-lang/core";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MINT } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { requestTokens } from "@/lib/faucet";
import { fetchCircle, fetchMembers } from "@/lib/program";
import { createConnection } from "@/lib/rpc";
import { claimDeposit, contribute, createCircle, joinCircle, leaveCircle, payout, tokenAccountOf } from "@/lib/tx";
import { getAccount } from "@solana/spl-token";

const KEYS = path.resolve(import.meta.dirname, "../../.keys");
const load = (f: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(KEYS, f), "utf8"))));
const haveKeys = fs.existsSync(path.join(KEYS, "deployer.json")) && fs.existsSync(path.join(KEYS, "faucet.json"));

const T = 1_000_000n;
const connection = createConnection();
const mint = new PublicKey(MINT);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Re-read until `done(value)` holds (or time runs out, returning the last value so the assertion shows it). */
async function settle<T>(read: () => Promise<T>, done: (value: T) => boolean, timeoutMs = 30_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (done(value) || Date.now() > deadline) return value;
    await wait(1_500);
  }
}

describe.skipIf(!haveKeys)("the app's transaction layer", () => {
  const deployer = haveKeys ? load("deployer.json") : (undefined as never);
  const faucet = haveKeys ? load("faucet.json") : (undefined as never);
  const players = Array.from({ length: 4 }, () => Keypair.generate());
  const wallets = players.map((p) => new Wallet(p));
  const balance = async (p: Keypair) => (await getAccount(connection, tokenAccountOf(MINT, p.publicKey))).amount;
  let circleAddress = "";

  it("funds four fresh wallets: SOL for fees, and 1,000 test tokens each through the faucet logic", async () => {
    const fund = new Transaction();
    for (const p of players) {
      fund.add(SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: p.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL }));
    }
    await sendAndConfirmTransaction(connection, fund, [deployer]);
    for (const p of players) {
      const r = await requestTokens(connection, faucet, mint, p.publicKey);
      expect(r).toMatchObject({ minted: true, balance: 1_000n * T });
    }
    // asking again does nothing: the wallet already has plenty
    expect(await requestTokens(connection, faucet, mint, players[0].publicKey)).toMatchObject({ minted: false });
  }, 180_000);

  it("creates a 3-member circle and reads it back", async () => {
    const { circle } = await createCircle(
      connection,
      wallets[0],
      { contribution: 10n * T, deposit: 20n * T, maxMembers: 3, roundSecs: 30 },
      MINT,
    );
    circleAddress = circle;
    expect(await fetchCircle(connection, circle)).toMatchObject({
      status: "open",
      maxMembers: 3,
      memberCount: 0,
      contribution: 10n * T,
      deposit: 20n * T,
      creator: players[0].publicKey.toBase58(),
    });
  }, 120_000);

  it("three members join and the circle starts", async () => {
    for (const w of wallets.slice(0, 3)) await joinCircle(connection, w, (await fetchCircle(connection, circleAddress))!);
    const c = (await fetchCircle(connection, circleAddress))!;
    expect(c).toMatchObject({ status: "active", memberCount: 3, currentRound: 0 });
    expect((await fetchMembers(connection, circleAddress)).map((m) => m.index)).toEqual([0, 1, 2]);
  }, 180_000);

  it("two members pay; paying out early fails with a plain-language reason", async () => {
    const c = (await fetchCircle(connection, circleAddress))!;
    await contribute(connection, wallets[0], c);
    await contribute(connection, wallets[1], c);
    await expect(contribute(connection, wallets[0], c)).rejects.toSatisfy((e: unknown) => explainError(e) === "You've already paid this round.");
    const members = await fetchMembers(connection, circleAddress);
    await expect(payout(connection, wallets[1], c, members)).rejects.toSatisfy(
      (e: unknown) =>
        explainError(e) === "This round isn't over yet. It ends when everyone has paid or the deadline passes.",
    );
  }, 180_000);

  it("after the deadline anyone can pay out: the recipient gets the full pot and the defaulter's deposit covers their share", async () => {
    await wait(33_000);
    const c = (await fetchCircle(connection, circleAddress))!;
    const members = await fetchMembers(connection, circleAddress);
    const before = await balance(players[0]);
    await payout(connection, wallets[3], c, members); // a bystander (player 3) pays it out
    expect((await balance(players[0])) - before).toBe(30n * T);
    const after = await fetchMembers(connection, circleAddress);
    expect(after[2].depositLeft).toBe(10n * T); // covered 10 of the 20 deposit
    expect((await fetchCircle(connection, circleAddress))!.currentRound).toBe(1);
  }, 180_000);

  it("the next two rounds are paid by everyone; the circle finishes", async () => {
    for (const round of [1, 2]) {
      const c = (await fetchCircle(connection, circleAddress))!;
      expect(c.currentRound).toBe(round);
      for (const w of wallets.slice(0, 3)) await contribute(connection, w, c);
      await payout(connection, wallets[round], c, await fetchMembers(connection, circleAddress));
    }
    expect(await fetchCircle(connection, circleAddress)).toMatchObject({ status: "completed", currentRound: 3 });
  }, 240_000);

  it("claiming gives back what is left of each deposit, and everyone ends exactly whole", async () => {
    const c = (await fetchCircle(connection, circleAddress))!;
    for (const w of wallets.slice(0, 3)) await claimDeposit(connection, w, c);
    for (const p of players.slice(0, 3)) expect(await balance(p)).toBe(1_000n * T);
    await expect(claimDeposit(connection, wallets[2], c)).rejects.toSatisfy((e: unknown) => explainError(e) === "There's no deposit left to claim.");
  }, 180_000);

  it("any member can leave an open circle: the newest member takes their seat", async () => {
    const { circle } = await createCircle(
      connection,
      wallets[0],
      { contribution: 10n * T, deposit: 20n * T, maxMembers: 4, roundSecs: 30 },
      MINT,
    );
    for (const w of wallets.slice(0, 3)) await joinCircle(connection, w, (await fetchCircle(connection, circle))!);
    const c = (await fetchCircle(connection, circle))!;
    await leaveCircle(connection, wallets[0], c, await fetchMembers(connection, circle));

    // The public devnet RPC is load-balanced: a read right after a confirmed transaction can come from a node that
    // has not caught up yet. Wait for the read to settle instead of asserting on the first answer.
    const members = await settle(() => fetchMembers(connection, circle), (m) => m.length === 2);
    expect(members.map((m) => [m.wallet, m.index])).toEqual([
      [players[2].publicKey.toBase58(), 0],
      [players[1].publicKey.toBase58(), 1],
    ]);
    expect(await balance(players[0])).toBe(1_000n * T); // deposit refunded
  }, 240_000);
});
