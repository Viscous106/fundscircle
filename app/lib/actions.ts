// Which buttons a person gets, and whether new-circle settings are acceptable. Mirrors the on-chain rules.
import { hasPaid, roundDeadline, type CircleView, type MemberView } from "@/lib/circle";

export type Action =
  | { kind: "connect" }
  | { kind: "join" }
  | { kind: "leave" }
  | { kind: "contribute" }
  | { kind: "payout" }
  | { kind: "claim"; amount: bigint };

/**
 * The program pays a round out when every member has paid it or the deadline has passed, and it needs the
 * complete member list (anything less is rejected with InvalidMembers).
 */
export function canPayout(circle: CircleView, members: MemberView[], nowSec: number): boolean {
  if (circle.status !== "active" || members.length !== circle.maxMembers) return false;
  const everyonePaid = members.every((m) => hasPaid(m, circle.currentRound));
  return everyonePaid || nowSec >= roundDeadline(circle);
}

export function availableActions(
  circle: CircleView,
  members: MemberView[],
  me: string | undefined,
  nowSec: number,
): Action[] {
  if (!me) return [{ kind: "connect" }];
  const mine = members.find((m) => m.wallet === me);

  if (circle.status === "open") {
    if (mine) return [{ kind: "leave" }];
    return circle.memberCount < circle.maxMembers ? [{ kind: "join" }] : [];
  }

  if (circle.status === "active") {
    const actions: Action[] = [];
    if (mine && !hasPaid(mine, circle.currentRound)) actions.push({ kind: "contribute" });
    if (canPayout(circle, members, nowSec)) actions.push({ kind: "payout" });
    return actions;
  }

  return mine && mine.depositLeft > 0n ? [{ kind: "claim", amount: mine.depositLeft }] : [];
}

/** Test tokens the wallet must hold for this action to work. */
export function tokensNeeded(circle: CircleView, action: Action): bigint {
  if (action.kind === "join") return circle.deposit;
  if (action.kind === "contribute") return circle.contribution;
  return 0n;
}

const UNIT = 1_000_000n;

/** "12.5" -> 12_500_000n (6 decimals). Null for anything that is not a plain non-negative decimal. */
export function parseTokens(input: string): bigint | null {
  const s = input.trim();
  if (!/^\d+(\.\d{1,6})?$/.test(s)) return null;
  const [whole, fraction = ""] = s.split(".");
  return BigInt(whole) * UNIT + BigInt(fraction.padEnd(6, "0"));
}

export const MIN_ROUND_SECS = 30;
export const MAX_ROUND_SECS = 90 * 24 * 60 * 60;
const MAX_CONTRIBUTION = 1_000_000n * UNIT;

export type NewCircleInput = { contribution: string; members: number; deposit: string; roundSecs: number };
export type NewCircleValue = { contribution: bigint; deposit: bigint; maxMembers: number; roundSecs: number };
export type Validation =
  | { ok: true; value: NewCircleValue }
  | { ok: false; errors: Partial<Record<keyof NewCircleInput, string>> };

export function validateNewCircle(input: NewCircleInput): Validation {
  const errors: Partial<Record<keyof NewCircleInput, string>> = {};

  const contribution = parseTokens(input.contribution);
  if (contribution === null || contribution === 0n) errors.contribution = "Enter an amount above 0.";
  else if (contribution > MAX_CONTRIBUTION) errors.contribution = "That amount is too large for a test circle.";

  if (!Number.isInteger(input.members) || input.members < 2 || input.members > 6) {
    errors.members = "A circle needs 2 to 6 members.";
  }

  const deposit = parseTokens(input.deposit);
  if (deposit === null) errors.deposit = "Enter the deposit as a number.";
  else if (deposit > MAX_CONTRIBUTION * 6n) errors.deposit = "That amount is too large for a test circle.";
  else if (contribution !== null && contribution > 0n && deposit < contribution) {
    errors.deposit = "The deposit must be at least one contribution.";
  }

  if (!Number.isInteger(input.roundSecs) || input.roundSecs < MIN_ROUND_SECS || input.roundSecs > MAX_ROUND_SECS) {
    errors.roundSecs = "Rounds must last between 30 seconds and 90 days.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { contribution: contribution!, deposit: deposit!, maxMembers: input.members, roundSecs: input.roundSecs },
  };
}
