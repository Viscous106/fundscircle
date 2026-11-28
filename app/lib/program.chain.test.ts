// Integration tests against the real devnet deployment (run with `pnpm test:chain`).
import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { PROGRAM_ID } from "@/lib/config";
import { circlePda, memberPda, vaultPda } from "@/lib/pdas";
import { fetchCircle, fetchCircles, fetchMembers, fetchVaultBalance } from "@/lib/program";
import { createConnection } from "@/lib/rpc";

// A completed 4-member circle created by scripts/demo-cycle.ts on devnet (Dara skipped round 1).
const DEMO_CIRCLE = "HgDtRG6Yo9UoyQpPDCxnF2d35nxBJjyLE4MXQu1bxkX9";
const T = 1_000_000n;
const connection = createConnection();
const programId = new PublicKey(PROGRAM_ID);

describe("reading the deployed program", () => {
  it("fetchCircle parses the demo circle", async () => {
    const c = await fetchCircle(connection, DEMO_CIRCLE);
    expect(c).toMatchObject({
      address: DEMO_CIRCLE,
      status: "completed",
      maxMembers: 4,
      memberCount: 4,
      currentRound: 4,
      contribution: 100n * T,
      deposit: 300n * T,
      roundSecs: 30,
    });
  });

  it("fetchCircle returns null for an address that is not a circle", async () => {
    expect(await fetchCircle(connection, "11111111111111111111111111111111")).toBeNull();
  });

  it("the PDA helpers reproduce the real on-chain addresses", async () => {
    const c = (await fetchCircle(connection, DEMO_CIRCLE))!;
    const derived = circlePda(programId, new PublicKey(c.creator), c.circleId);
    expect(derived.toBase58()).toBe(DEMO_CIRCLE);

    const members = await fetchMembers(connection, DEMO_CIRCLE);
    for (const m of members) {
      expect(memberPda(programId, derived, new PublicKey(m.wallet)).toBase58()).toBe(m.address);
    }
  });

  it("fetchMembers returns every member in slot order with deposits settled", async () => {
    const members = await fetchMembers(connection, DEMO_CIRCLE);
    expect(members.map((m) => m.index)).toEqual([0, 1, 2, 3]);
    expect(members.every((m) => m.depositLeft === 0n)).toBe(true); // all claimed
    expect(members.every((m) => m.paidMask > 0)).toBe(true);
  });

  it("fetchVaultBalance reads an emptied vault", async () => {
    expect(await fetchVaultBalance(connection, DEMO_CIRCLE)).toBe(0n);
    expect(vaultPda(programId, new PublicKey(DEMO_CIRCLE)).toBase58().length).toBeGreaterThan(30);
  });

  it("fetchCircles lists circles newest first and includes the demo circle", async () => {
    const circles = await fetchCircles(connection);
    expect(circles.length).toBeGreaterThanOrEqual(3);
    expect(circles.map((c) => c.address)).toContain(DEMO_CIRCLE);
    const ids = circles.map((c) => c.circleId);
    expect(ids).toEqual([...ids].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0)));
  });
});
