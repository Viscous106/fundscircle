import { describe, expect, it } from "vitest";
import { FAUCET_AMOUNT, FAUCET_TOP_UP_BELOW, createLimiter, parseWallet, shouldMint } from "@/lib/faucet";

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
