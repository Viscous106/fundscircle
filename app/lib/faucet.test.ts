import { describe, expect, it } from "vitest";
import {
  FAUCET_AMOUNT,
  FAUCET_TOP_UP_BELOW,
  FAUCET_SOL_RESERVE,
  SOL_DRIP_LAMPORTS,
  SOL_TOP_UP_BELOW,
  createLimiter,
  formatSol,
  needsFunds,
  parseWallet,
  planSolDrip,
  shouldMint,
} from "@/lib/faucet";

const T = 1_000_000n;

describe("shouldMint: only top up wallets that are running low", () => {
  it("mints to an empty wallet", () => expect(shouldMint(0n)).toBe(true));
  it("mints just below the threshold", () => expect(shouldMint(FAUCET_TOP_UP_BELOW - 1n)).toBe(true));
  it("does not mint at the threshold", () => expect(shouldMint(FAUCET_TOP_UP_BELOW)).toBe(false));
  it("does not mint to a wallet that already has plenty", () => expect(shouldMint(5_000n * T)).toBe(false));
  it("hands out 1,000 tokens at a time", () => expect(FAUCET_AMOUNT).toBe(1_000n * T));
});

describe("parseWallet", () => {
  it("accepts a valid address", () => {
    expect(parseWallet("DCocCB4vmKXkswg31YMTJJ9VX7Z7peEBxj7Z2mRhHEaD")?.toBase58()).toBe(
      "DCocCB4vmKXkswg31YMTJJ9VX7Z7peEBxj7Z2mRhHEaD",
    );
  });
  it.each([undefined, null, 42, "", "not-an-address", "1111"])("rejects %j", (v) => {
    expect(parseWallet(v)).toBeNull();
  });
});

describe("createLimiter: a sliding window per key", () => {
  it("allows up to max hits in the window, then blocks", () => {
    const limiter = createLimiter({ max: 3, windowMs: 1_000 });
    expect([1, 2, 3, 4].map(() => limiter.hit("ip", 0))).toEqual([true, true, true, false]);
  });
  it("lets hits through again once the window has passed", () => {
    const limiter = createLimiter({ max: 1, windowMs: 1_000 });
    expect(limiter.hit("ip", 0)).toBe(true);
    expect(limiter.hit("ip", 500)).toBe(false);
    expect(limiter.hit("ip", 1_001)).toBe(true);
  });
  it("keeps keys separate", () => {
    const limiter = createLimiter({ max: 1, windowMs: 1_000 });
    expect(limiter.hit("a", 0)).toBe(true);
    expect(limiter.hit("b", 0)).toBe(true);
  });
  it("does not grow forever: idle keys are forgotten", () => {
    const limiter = createLimiter({ max: 1, windowMs: 1_000 });
    for (let i = 0; i < 50; i++) limiter.hit(`k${i}`, 0);
    limiter.hit("late", 10_000);
    expect(limiter.size()).toBe(1);
  });
});

const SOL = 1_000_000_000;

describe("planSolDrip: give a wallet fee money once it is nearly empty", () => {
  it("sends to an empty wallet", () => expect(planSolDrip(0, 1 * SOL)).toBe("send"));
  it("sends just below the threshold", () => expect(planSolDrip(SOL_TOP_UP_BELOW - 1, 1 * SOL)).toBe("send"));
  it("does not send at the threshold", () => expect(planSolDrip(SOL_TOP_UP_BELOW, 1 * SOL)).toBe("has-enough"));
  it("does not send to a wallet with plenty", () => expect(planSolDrip(2 * SOL, 1 * SOL)).toBe("has-enough"));
  it("keeps a reserve: a nearly empty faucet sends nothing", () => {
    expect(planSolDrip(0, SOL_DRIP_LAMPORTS)).toBe("faucet-empty");
  });
  it("sends when the faucet holds exactly the drip plus the reserve", () => {
    expect(planSolDrip(0, SOL_DRIP_LAMPORTS + FAUCET_SOL_RESERVE)).toBe("send");
  });
  it("one lamport short of drip plus reserve is already too low", () => {
    expect(planSolDrip(0, SOL_DRIP_LAMPORTS + FAUCET_SOL_RESERVE - 1)).toBe("faucet-empty");
  });
  // Measured on devnet: a whole 2-member circle (create, join, pay x2, payout x2, claim) cost its busiest wallet 0.0038 SOL.
  it("a drip covers at least two whole circles (measured cost 3.8M lamports each)", () => {
    expect(SOL_DRIP_LAMPORTS).toBeGreaterThanOrEqual(2 * 3_800_000);
  });
  it("a wallet counts as low only when it could not finish one circle", () => {
    expect(SOL_TOP_UP_BELOW).toBeGreaterThanOrEqual(3_800_000);
    expect(SOL_TOP_UP_BELOW).toBeLessThan(SOL_DRIP_LAMPORTS);
  });
});

describe("formatSol", () => {
  it.each([
    [0, "0"],
    [30_000_000, "0.03"],
    [1_500_000_000, "1.5"],
    [2_000_000_000, "2"],
    [1_234_567, "0.001"],
    [400_000, "<0.001"],
  ])("%d lamports -> %s", (lamports, text) => expect(formatSol(lamports)).toBe(text));
});

describe("needsFunds: what a wallet is missing before it can use the app", () => {
  it("a new wallet needs both", () => expect(needsFunds(0n, 0)).toEqual({ tokens: true, sol: true }));
  it("tokens but no SOL needs only SOL", () => {
    expect(needsFunds(1_000n * T, 0)).toEqual({ tokens: false, sol: true });
  });
  it("SOL but no tokens needs only tokens", () => {
    expect(needsFunds(0n, SOL)).toEqual({ tokens: true, sol: false });
  });
  it("a ready wallet needs nothing", () => expect(needsFunds(1_000n * T, SOL)).toEqual({ tokens: false, sol: false }));
  it("unknown balances are not reported as missing", () => {
    expect(needsFunds(undefined, undefined)).toEqual({ tokens: false, sol: false });
  });
});
