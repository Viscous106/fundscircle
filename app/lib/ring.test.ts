import { describe, expect, it } from "vitest";
import type { CircleView, MemberView } from "@/lib/circle";
import { legendStates, roundProgress, seatLabel, seatStates, seatsFromCounts } from "@/lib/ring";

const circle = (over: Partial<CircleView> = {}): CircleView => ({
  address: "c",
  creator: "x",
  mint: "m",
  circleId: 1n,
  contribution: 100n,
  deposit: 300n,
  maxMembers: 4,
  memberCount: 4,
  roundSecs: 60,
  currentRound: 1,
  roundStart: 1_000,
  status: "active",
  ...over,
});

const member = (index: number, paidMask: number): MemberView => ({
  address: `m${index}`,
  wallet: `w${index}`,
  index,
  paidMask,
  depositLeft: 300n,
});

describe("seatStates", () => {
  it("an open circle shows joined seats and empty seats", () => {
    const seats = seatStates(circle({ status: "open", memberCount: 2, currentRound: 0 }), [member(0, 0), member(1, 0)], 0);
    expect(seats.map((s) => s.state)).toEqual(["joined", "joined", "empty", "empty"]);
  });

  it("during a round: whose turn it is, who has paid, who is still to pay", () => {
    // round 1: member 1 is the recipient; members 0 and 2 paid (bit 1), member 3 has not
    const members = [member(0, 0b10), member(1, 0b10), member(2, 0b10), member(3, 0)];
    const seats = seatStates(circle(), members, 1_010);
    expect(seats.map((s) => s.state)).toEqual(["paid", "turn", "paid", "waiting"]);
  });

  it("after the deadline an unpaid member is shown as missed", () => {
    const members = [member(0, 0b10), member(1, 0b10), member(2, 0b10), member(3, 0)];
    const seats = seatStates(circle(), members, 1_061);
    expect(seats[3].state).toBe("missed");
    expect(seats[1].state).toBe("turn"); // the recipient keeps the coin
  });

  it("only the bit for the current round counts", () => {
    // member 0 paid round 0 (bit 0) but not round 1
    const members = [member(0, 0b01), member(1, 0), member(2, 0), member(3, 0)];
    const seats = seatStates(circle(), members, 1_010);
    expect(seats[0].state).toBe("waiting");
  });

  it("a finished circle shows every seat as done", () => {
    const seats = seatStates(circle({ status: "completed", currentRound: 4 }), [member(0, 15), member(1, 15), member(2, 15), member(3, 15)], 9_999);
    expect(seats.every((s) => s.state === "done")).toBe(true);
  });

  it("always returns one seat per place in the circle, numbered from 1", () => {
    const seats = seatStates(circle({ status: "open", memberCount: 0, maxMembers: 3 }), [], 0);
    expect(seats.map((s) => s.slot)).toEqual([1, 2, 3]);
  });
});

describe("seatsFromCounts (list rows: no member fetch, counts only)", () => {
  it("open: joined seats then empty seats", () => {
    const seats = seatsFromCounts(circle({ status: "open", memberCount: 2, currentRound: 0 }));
    expect(seats.map((s) => s.state)).toEqual(["joined", "joined", "empty", "empty"]);
  });
  it("active: the recipient's seat holds the coin, the rest are joined", () => {
    const seats = seatsFromCounts(circle({ currentRound: 2 }));
    expect(seats.map((s) => s.state)).toEqual(["joined", "joined", "turn", "joined"]);
  });
  it("completed: every seat is done", () => {
    const seats = seatsFromCounts(circle({ status: "completed", currentRound: 4 }));
    expect(seats.map((s) => s.state)).toEqual(["done", "done", "done", "done"]);
  });
});

describe("seatLabel (what the member ledger says)", () => {
  it("has plain wording for every state", () => {
    expect(seatLabel("turn")).toBe("Receives the pot");
    expect(seatLabel("paid")).toBe("Paid");
    expect(seatLabel("waiting")).toBe("Not paid yet");
    expect(seatLabel("missed")).toBe("Missed");
    expect(seatLabel("joined")).toBe("Joined");
    expect(seatLabel("done")).toBe("Done");
    expect(seatLabel("empty")).toBe("Open seat");
  });
});

describe("roundProgress (share of the round still left)", () => {
  it("is 1 at the start of a round and 0 at the deadline", () => {
    expect(roundProgress(circle(), 1_000)).toBe(1);
    expect(roundProgress(circle(), 1_060)).toBe(0);
  });
  it("is the remaining fraction in between", () => {
    expect(roundProgress(circle(), 1_015)).toBeCloseTo(0.75);
  });
  it("is null when no round is running", () => {
    expect(roundProgress(circle({ status: "open" }), 1_010)).toBeNull();
    expect(roundProgress(circle({ status: "completed" }), 1_010)).toBeNull();
  });
  it("never leaves the 0..1 range", () => {
    expect(roundProgress(circle(), 5_000)).toBe(0);
    expect(roundProgress(circle(), 500)).toBe(1);
  });
});

describe("legendStates: only explain what the ring can show right now", () => {
  it("a running circle explains the coin, paid, missed", () => {
    expect(legendStates("active")).toEqual(["turn", "paid", "waiting", "missed"]);
  });
  it("an open circle explains joined and open seats", () => {
    expect(legendStates("open")).toEqual(["joined", "empty"]);
  });
  it("a finished circle explains done", () => expect(legendStates("completed")).toEqual(["done"]));
  it("every legend state has a plain label", () => {
    for (const status of ["open", "active", "completed"] as const) {
      for (const state of legendStates(status)) expect(seatLabel(state).length).toBeGreaterThan(0);
    }
  });
});
