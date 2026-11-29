import { BN } from "@anchor-lang/core";
import { describe, expect, it } from "vitest";
import {
  coverage,
  createdSince,
  formatClock,
  formatDuration,
  formatTokens,
  fullGuaranteeDeposit,
  hasPaid,
  listOrder,
  parseCircle,
  parseMember,
  roundDeadline,
  secondsLeft,
  shortKey,
  statusText,
} from "@/lib/circle";

const T = 1_000_000n; // one whole token (6 decimals)

describe("coverage (Option B: deposit decides how many missed payments are covered)", () => {
  it("deposit == contribution covers 1 of n-1", () => {
    expect(coverage(100n * T, 100n * T, 4)).toEqual({ covered: 1, needed: 3, full: false });
  });
  it("deposit == contribution x (n-1) is a full guarantee", () => {
    expect(coverage(100n * T, 300n * T, 4)).toEqual({ covered: 3, needed: 3, full: true });
  });
  it("rounds down: 250 for contribution 100 covers 2", () => {
    expect(coverage(100n * T, 250n * T, 4)).toMatchObject({ covered: 2, full: false });
  });
  it("a bigger deposit never reports more than n-1", () => {
    expect(coverage(100n * T, 1000n * T, 4)).toEqual({ covered: 3, needed: 3, full: true });
  });
  it("two members need one covered payment", () => {
    expect(coverage(100n * T, 100n * T, 2)).toEqual({ covered: 1, needed: 1, full: true });
  });
  it("a zero contribution covers nothing instead of dividing by zero", () => {
    expect(coverage(0n, 100n * T, 4)).toMatchObject({ covered: 0 });
  });
  it("fullGuaranteeDeposit = contribution x (members - 1)", () => {
    expect(fullGuaranteeDeposit(100n * T, 4)).toBe(300n * T);
  });
});

describe("formatTokens", () => {
  it("shows whole numbers without decimals", () => expect(formatTokens(100n * T)).toBe("100"));
  it("keeps meaningful decimals and trims trailing zeros", () => expect(formatTokens(1_250_000n)).toBe("1.25"));
  it("separates thousands", () => expect(formatTokens(1_234_567n * T)).toBe("1,234,567"));
  it("shows sub-unit amounts", () => expect(formatTokens(500_000n)).toBe("0.5"));
  it("shows zero", () => expect(formatTokens(0n)).toBe("0"));
});

describe("formatDuration", () => {
  it("seconds", () => expect(formatDuration(30)).toBe("30 seconds"));
  it("a single unit is singular", () => expect(formatDuration(60)).toBe("1 minute"));
  it("minutes", () => expect(formatDuration(150)).toBe("2.5 minutes"));
  it("hours", () => expect(formatDuration(7_200)).toBe("2 hours"));
  it("days", () => expect(formatDuration(30 * 86_400)).toBe("30 days"));
  it("a countdown clock mm:ss", () => expect(formatClock(83)).toBe("1:23"));
  it("a countdown clock with hours", () => expect(formatClock(3_725)).toBe("1:02:05"));
  it("a countdown clock at zero", () => expect(formatClock(0)).toBe("0:00"));
});

describe("statusText", () => {
  const base = { maxMembers: 4, memberCount: 2, currentRound: 1 };
  it("open circle says how many have joined", () => {
    expect(statusText({ ...base, status: "open" })).toBe("Open, 2 of 4 joined");
  });
  it("active circle says which round it is on (1-based)", () => {
    expect(statusText({ ...base, status: "active" })).toBe("Round 2 of 4");
  });
  it("completed circle says finished", () => {
    expect(statusText({ ...base, status: "completed" })).toBe("Finished");
  });
});

describe("shortKey", () => {
  it("keeps the first and last four characters", () => {
    expect(shortKey("DCocCB4vmKXkswg31YMTJJ9VX7Z7peEBxj7Z2mRhHEaD")).toBe("DCoc…HEaD");
  });
});

describe("parseCircle / parseMember convert the on-chain account shape", () => {
  const raw = {
    creator: { toBase58: () => "creator" },
    mint: { toBase58: () => "mint" },
    circleId: new BN("1764379000123"),
    contribution: new BN((100n * T).toString()),
    deposit: new BN((300n * T).toString()),
    maxMembers: 4,
    memberCount: 3,
    roundSecs: new BN(30),
    currentRound: 1,
    roundStart: new BN(1_000),
    status: { active: {} },
  };

  it("turns BN into bigint/number and the enum into a string", () => {
    expect(parseCircle("addr", raw as never)).toEqual({
      address: "addr",
      creator: "creator",
      mint: "mint",
      circleId: 1764379000123n,
      contribution: 100n * T,
      deposit: 300n * T,
      maxMembers: 4,
      memberCount: 3,
      roundSecs: 30,
      currentRound: 1,
      roundStart: 1000,
      status: "active",
    });
  });

  it("reads each status", () => {
    expect(parseCircle("a", { ...raw, status: { open: {} } } as never).status).toBe("open");
    expect(parseCircle("a", { ...raw, status: { completed: {} } } as never).status).toBe("completed");
  });

  it("parses a member and reads the paid bit for a round", () => {
    const m = parseMember("maddr", {
      wallet: { toBase58: () => "wallet" },
      index: 2,
      paidMask: 0b101,
      depositLeft: new BN((200n * T).toString()),
    } as never);
    expect(m).toEqual({ address: "maddr", wallet: "wallet", index: 2, paidMask: 5, depositLeft: 200n * T });
    expect(hasPaid(m, 0)).toBe(true);
    expect(hasPaid(m, 1)).toBe(false);
    expect(hasPaid(m, 2)).toBe(true);
  });
});

describe("createdSince (hide old test circles from the list)", () => {
  const at = (ms: number) => ({ circleId: BigInt(ms) }) as never;
  const circles = [at(1_000), at(2_000), at(3_000)];
  it("keeps circles created at or after the cutoff", () => {
    expect(createdSince(circles, 2_000).map((c: { circleId: bigint }) => c.circleId)).toEqual([2_000n, 3_000n]);
  });
  it("a cutoff of 0 keeps everything", () => expect(createdSince(circles, 0)).toHaveLength(3));
  it("a cutoff in the future hides everything", () => expect(createdSince(circles, 9_999)).toHaveLength(0));
});

describe("round timing", () => {
  const circle = { roundStart: 1_000, roundSecs: 30 } as never;
  it("deadline is round start + round length", () => expect(roundDeadline(circle)).toBe(1_030));
  it("counts down in whole seconds", () => expect(secondsLeft(circle, 1_010)).toBe(20));
  it("never goes negative after the deadline", () => expect(secondsLeft(circle, 5_000)).toBe(0));
});

describe("listOrder (what a visitor should see first)", () => {
  const c = (status: string, circleId: number) => ({ status, circleId: BigInt(circleId) }) as never;
  const order = (xs: unknown[]) => listOrder(xs as never[]).map((x) => `${(x as { status: string }).status}${(x as { circleId: bigint }).circleId}`);

  it("puts open circles first, then running, then finished", () => {
    expect(order([c("completed", 5), c("active", 4), c("open", 3)])).toEqual(["open3", "active4", "completed5"]);
  });
  it("newest first inside each group", () => {
    expect(order([c("open", 1), c("open", 3), c("open", 2)])).toEqual(["open3", "open2", "open1"]);
  });
  it("does not change the array it is given", () => {
    const input = [c("completed", 1), c("open", 2)];
    listOrder(input);
    expect((input[0] as { status: string }).status).toBe("completed");
  });
  it("an empty list stays empty", () => expect(listOrder([])).toEqual([]));
});
