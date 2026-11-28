import { describe, expect, it } from "vitest";
import type { CircleView, MemberView } from "@/lib/circle";
import { availableActions, canPayout, parseTokens, tokensNeeded, validateNewCircle } from "@/lib/actions";

const T = 1_000_000n;

const circle = (over: Partial<CircleView> = {}): CircleView => ({
  address: "c",
  creator: "x",
  mint: "m",
  circleId: 1n,
  contribution: 100n * T,
  deposit: 300n * T,
  maxMembers: 3,
  memberCount: 3,
  roundSecs: 60,
  currentRound: 0,
  roundStart: 1_000,
  status: "active",
  ...over,
});

const member = (index: number, paidMask = 0, depositLeft = 300n * T): MemberView => ({
  address: `m${index}`,
  wallet: `w${index}`,
  index,
  paidMask,
  depositLeft,
});

describe("canPayout mirrors the program", () => {
  const all = [member(0, 1), member(1, 1), member(2, 1)];
  it("is open once every member has paid, even before the deadline", () => {
    expect(canPayout(circle(), all, 1_010)).toBe(true);
  });
  it("is closed while someone has not paid and the deadline is ahead", () => {
    expect(canPayout(circle(), [member(0, 1), member(1, 1), member(2, 0)], 1_010)).toBe(false);
  });
  it("opens at the deadline even if someone has not paid", () => {
    expect(canPayout(circle(), [member(0, 1), member(1, 1), member(2, 0)], 1_060)).toBe(true);
  });
  it("needs the full member list (a partial list would be rejected on-chain)", () => {
    expect(canPayout(circle(), [member(0, 1), member(1, 1)], 2_000)).toBe(false);
  });
  it("is closed unless the circle is active", () => {
    expect(canPayout(circle({ status: "open" }), all, 2_000)).toBe(false);
    expect(canPayout(circle({ status: "completed" }), all, 2_000)).toBe(false);
  });
  it("only the bit for the current round counts", () => {
    const c = circle({ currentRound: 1 });
    expect(canPayout(c, [member(0, 0b01), member(1, 0b01), member(2, 0b01)], 1_010)).toBe(false);
    expect(canPayout(c, [member(0, 0b10), member(1, 0b10), member(2, 0b10)], 1_010)).toBe(true);
  });
});

describe("availableActions", () => {
  it("without a wallet the only action is to connect", () => {
    expect(availableActions(circle(), [member(0)], undefined, 1_010)).toEqual([{ kind: "connect" }]);
  });

  it("an open circle offers joining to a non-member with a free seat", () => {
    const c = circle({ status: "open", memberCount: 1 });
    expect(availableActions(c, [member(0)], "stranger", 0)).toEqual([{ kind: "join" }]);
  });

  it("a full open circle offers nothing to a non-member", () => {
    const c = circle({ status: "open", memberCount: 3 });
    expect(availableActions(c, [member(0), member(1), member(2)], "stranger", 0)).toEqual([]);
  });

  it("an open circle lets a member leave", () => {
    const c = circle({ status: "open", memberCount: 2 });
    expect(availableActions(c, [member(0), member(1)], "w1", 0)).toEqual([{ kind: "leave" }]);
  });

  it("an active circle asks a member who has not paid to contribute", () => {
    const members = [member(0, 0), member(1, 0), member(2, 0)];
    expect(availableActions(circle(), members, "w1", 1_010)).toEqual([{ kind: "contribute" }]);
  });

  it("a member who has paid has nothing to do until the payout", () => {
    const members = [member(0, 0), member(1, 1), member(2, 0)];
    expect(availableActions(circle(), members, "w1", 1_010)).toEqual([]);
  });

  it("anyone connected can pay the round out once it is due, and the payer can still contribute first", () => {
    const members = [member(0, 1), member(1, 1), member(2, 0)];
    expect(availableActions(circle(), members, "w2", 1_100)).toEqual([{ kind: "contribute" }, { kind: "payout" }]);
    expect(availableActions(circle(), members, "stranger", 1_100)).toEqual([{ kind: "payout" }]);
  });

  it("a finished circle lets a member claim what is left of their deposit", () => {
    const c = circle({ status: "completed", currentRound: 3 });
    const members = [member(0, 7, 300n * T), member(1, 7, 200n * T), member(2, 7, 0n)];
    expect(availableActions(c, members, "w1", 9_999)).toEqual([{ kind: "claim", amount: 200n * T }]);
  });

  it("a finished circle has nothing to claim once the deposit is gone", () => {
    const c = circle({ status: "completed", currentRound: 3 });
    const members = [member(0, 7, 300n * T), member(1, 7, 200n * T), member(2, 7, 0n)];
    expect(availableActions(c, members, "w2", 9_999)).toEqual([]);
  });
});

describe("tokensNeeded", () => {
  it("joining locks the deposit", () => expect(tokensNeeded(circle(), { kind: "join" })).toBe(300n * T));
  it("contributing pays one contribution", () => expect(tokensNeeded(circle(), { kind: "contribute" })).toBe(100n * T));
  it("leaving, paying out and claiming cost no tokens", () => {
    expect(tokensNeeded(circle(), { kind: "leave" })).toBe(0n);
    expect(tokensNeeded(circle(), { kind: "payout" })).toBe(0n);
    expect(tokensNeeded(circle(), { kind: "claim", amount: 5n })).toBe(0n);
    expect(tokensNeeded(circle(), { kind: "connect" })).toBe(0n);
  });
});

describe("parseTokens", () => {
  it("whole numbers", () => expect(parseTokens("100")).toBe(100_000_000n));
  it("decimals up to six places", () => expect(parseTokens("12.5")).toBe(12_500_000n));
  it("ignores surrounding spaces", () => expect(parseTokens(" 3 ")).toBe(3_000_000n));
  it.each(["", "abc", "-5", "1.2345678", "1,5", "1e3", "."])("rejects %j", (s) => expect(parseTokens(s)).toBeNull());
});

describe("validateNewCircle", () => {
  const good = { contribution: "100", members: 4, deposit: "300", roundSecs: 3_600 };

  it("accepts sensible settings and converts to base units", () => {
    expect(validateNewCircle(good)).toEqual({
      ok: true,
      value: { contribution: 100n * T, deposit: 300n * T, maxMembers: 4, roundSecs: 3_600 },
    });
  });

  it("accepts a deposit of exactly one contribution (the program minimum)", () => {
    expect(validateNewCircle({ ...good, deposit: "100" }).ok).toBe(true);
  });

  it("rejects a deposit below one contribution", () => {
    const r = validateNewCircle({ ...good, deposit: "99.99" });
    expect(r).toEqual({ ok: false, errors: { deposit: "The deposit must be at least one contribution." } });
  });

  it("rejects a zero or unreadable contribution", () => {
    expect(validateNewCircle({ ...good, contribution: "0" })).toMatchObject({ ok: false, errors: { contribution: "Enter an amount above 0." } });
    expect(validateNewCircle({ ...good, contribution: "abc" })).toMatchObject({ ok: false, errors: { contribution: "Enter an amount above 0." } });
  });

  it("rejects an enormous contribution", () => {
    expect(validateNewCircle({ ...good, contribution: "10000000" })).toMatchObject({ ok: false, errors: { contribution: "That amount is too large for a test circle." } });
  });

  it.each([1, 7, 2.5])("rejects %s members", (members) => {
    expect(validateNewCircle({ ...good, members })).toMatchObject({ ok: false, errors: { members: "A circle needs 2 to 6 members." } });
  });

  it.each([29, 7_776_001])("rejects a round of %s seconds", (roundSecs) => {
    expect(validateNewCircle({ ...good, roundSecs })).toMatchObject({
      ok: false,
      errors: { roundSecs: "Rounds must last between 30 seconds and 90 days." },
    });
  });

  it("reports every problem at once", () => {
    const r = validateNewCircle({ contribution: "0", members: 9, deposit: "x", roundSecs: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["contribution", "deposit", "members", "roundSecs"]);
  });
});
