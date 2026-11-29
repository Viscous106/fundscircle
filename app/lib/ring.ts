import { formatTokens, hasPaid, roundDeadline, statusText, type CircleView, type MemberView } from "@/lib/circle";

/**
 * What a seat in the ring means:
 *  empty    nobody has taken this place yet
 *  joined   in the circle, no round running yet
 *  turn     this round's recipient (holds the coin)
 *  paid     has contributed this round
 *  waiting  has not contributed yet, round still running
 *  missed   has not contributed and the round deadline has passed
 *  done     the circle has finished
 */
export type SeatState = "empty" | "joined" | "turn" | "paid" | "waiting" | "missed" | "done";

export type Seat = { slot: number; state: SeatState; wallet?: string };

export function seatStates(circle: CircleView, members: MemberView[], nowSec: number): Seat[] {
  const bySlot = new Map(members.map((m) => [m.index, m]));
  const pastDeadline = nowSec >= roundDeadline(circle);

  return Array.from({ length: circle.maxMembers }, (_, i) => {
    const m = bySlot.get(i);
    const slot = i + 1;
    if (!m) return { slot, state: "empty" };
    const seat = { slot, wallet: m.wallet };
    if (circle.status === "open") return { ...seat, state: "joined" };
    if (circle.status === "completed") return { ...seat, state: "done" };
    if (i === circle.currentRound) return { ...seat, state: "turn" };
    if (hasPaid(m, circle.currentRound)) return { ...seat, state: "paid" };
    return { ...seat, state: pastDeadline ? "missed" : "waiting" };
  });
}

/** Text for the middle of the ring. */
export function ringCenter(circle: CircleView): { big: string; small: string } {
  const pot = formatTokens(circle.contribution * BigInt(circle.maxMembers));
  if (circle.status === "active") return { big: pot, small: "in this round's pot" };
  if (circle.status === "open") return { big: `${circle.memberCount}/${circle.maxMembers}`, small: "joined" };
  // Finished: keep the centre short enough to sit between the seats; the status lives in the caption.
  return { big: pot, small: "paid out each round" };
}

/** Spoken description of the whole ring, for screen readers. */
export function describeRing(circle: CircleView, seats: Seat[]): string {
  return `${statusText(circle)}. ${seats.map((s) => `Seat ${s.slot}: ${seatLabel(s.state)}`).join(". ")}.`;
}

const LABELS: Record<SeatState, string> = {
  empty: "Open seat",
  joined: "Joined",
  turn: "Receives the pot",
  paid: "Paid",
  waiting: "Not paid yet",
  missed: "Missed",
  done: "Done",
};

export const seatLabel = (state: SeatState) => LABELS[state];

/** Seats from counts alone (no member list): enough for a list row, and costs no extra requests. */
export function seatsFromCounts(circle: CircleView): Seat[] {
  return Array.from({ length: circle.maxMembers }, (_, i) => {
    const slot = i + 1;
    if (circle.status === "completed") return { slot, state: "done" };
    if (circle.status === "active") return { slot, state: i === circle.currentRound ? "turn" : "joined" };
    return { slot, state: i < circle.memberCount ? "joined" : "empty" };
  });
}

/** Share of the current round still left, 1 -> 0. Null when no round is running. */
export function roundProgress(circle: CircleView, nowSec: number): number | null {
  if (circle.status !== "active" || circle.roundSecs <= 0) return null;
  const left = roundDeadline(circle) - nowSec;
  return Math.min(1, Math.max(0, left / circle.roundSecs));
}

/** The seat states worth explaining under the ring for a circle in this status. */
export function legendStates(status: CircleView["status"]): SeatState[] {
  if (status === "open") return ["joined", "empty"];
  if (status === "completed") return ["done"];
  return ["turn", "paid", "waiting", "missed"];
}
