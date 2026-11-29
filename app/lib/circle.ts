// Plain view-models for the on-chain accounts, plus the pure rules the UI shows (coverage, timing, formatting).

export type CircleStatus = "open" | "active" | "completed";

export type CircleView = {
  address: string;
  creator: string;
  mint: string;
  circleId: bigint;
  contribution: bigint; // base units
  deposit: bigint; // base units
  maxMembers: number;
  memberCount: number;
  roundSecs: number;
  currentRound: number;
  roundStart: number; // unix seconds
  status: CircleStatus;
};

export type MemberView = {
  address: string;
  wallet: string;
  index: number;
  paidMask: number;
  depositLeft: bigint; // base units
};

type BnLike = { toString(): string };
type KeyLike = { toBase58(): string };

/** What Anchor's `program.account.circle.fetch` returns (camelCase, BN numbers, enum as { variant: {} }). */
export type RawCircle = {
  creator: KeyLike;
  mint: KeyLike;
  circleId: BnLike;
  contribution: BnLike;
  deposit: BnLike;
  maxMembers: number;
  memberCount: number;
  roundSecs: BnLike;
  currentRound: number;
  roundStart: BnLike;
  status: Record<string, unknown>;
};

export type RawMember = {
  wallet: KeyLike;
  index: number;
  paidMask: number;
  depositLeft: BnLike;
};

export function parseCircle(address: string, raw: RawCircle): CircleView {
  return {
    address,
    creator: raw.creator.toBase58(),
    mint: raw.mint.toBase58(),
    circleId: BigInt(raw.circleId.toString()),
    contribution: BigInt(raw.contribution.toString()),
    deposit: BigInt(raw.deposit.toString()),
    maxMembers: raw.maxMembers,
    memberCount: raw.memberCount,
    roundSecs: Number(raw.roundSecs.toString()),
    currentRound: raw.currentRound,
    roundStart: Number(raw.roundStart.toString()),
    status: Object.keys(raw.status)[0] as CircleStatus,
  };
}

export function parseMember(address: string, raw: RawMember): MemberView {
  return {
    address,
    wallet: raw.wallet.toBase58(),
    index: raw.index,
    paidMask: raw.paidMask,
    depositLeft: BigInt(raw.depositLeft.toString()),
  };
}

/**
 * Keep circles created at or after `sinceMs`. A circle's id is the creation time in milliseconds (the app and the
 * scripts both use Date.now()), so this hides old test circles without any extra data.
 */
export const createdSince = <T extends { circleId: bigint }>(circles: T[], sinceMs: number): T[] =>
  circles.filter((c) => c.circleId >= BigInt(sinceMs));

const GROUP = { open: 0, active: 1, completed: 2 } as const;

/** The order a visitor wants: circles they can still join first, then running ones, finished last; newest first within each. */
export const listOrder = <T extends { status: CircleStatus; circleId: bigint }>(circles: T[]): T[] =>
  [...circles].sort((a, b) => GROUP[a.status] - GROUP[b.status] || (a.circleId < b.circleId ? 1 : a.circleId > b.circleId ? -1 : 0));

export const hasPaid = (member: MemberView, round: number) => ((member.paidMask >> round) & 1) === 1;

/**
 * How many missed payments a deposit covers. A member can miss at most `members - 1` payments that matter
 * (their own turn is free), so a deposit of `contribution x (members - 1)` is a full guarantee.
 */
export function coverage(contribution: bigint, deposit: bigint, members: number) {
  const needed = Math.max(members - 1, 0);
  const covers = contribution === 0n ? 0 : Number(deposit / contribution);
  const covered = Math.min(covers, needed);
  return { covered, needed, full: covered >= needed };
}

export const fullGuaranteeDeposit = (contribution: bigint, members: number) =>
  contribution * BigInt(Math.max(members - 1, 0));

export const roundDeadline = (c: Pick<CircleView, "roundStart" | "roundSecs">) => c.roundStart + c.roundSecs;

export const secondsLeft = (c: Pick<CircleView, "roundStart" | "roundSecs">, nowSec: number) =>
  Math.max(0, roundDeadline(c) - nowSec);

/** 1_250_000n -> "1.25", 100_000_000n -> "100", with thousands separators. */
export function formatTokens(raw: bigint, decimals = 6): string {
  const unit = 10n ** BigInt(decimals);
  const whole = (raw / unit).toLocaleString("en-US");
  const fraction = (raw % unit).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

export function statusText(c: Pick<CircleView, "status" | "maxMembers" | "memberCount" | "currentRound">): string {
  if (c.status === "open") return `Open, ${c.memberCount} of ${c.maxMembers} joined`;
  if (c.status === "active") return `Round ${c.currentRound + 1} of ${c.maxMembers}`;
  return "Finished";
}

/** 30 -> "30 seconds", 60 -> "1 minute", 150 -> "2.5 minutes", 7200 -> "2 hours", 2592000 -> "30 days". */
export function formatDuration(secs: number): string {
  const units: [string, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
    ["second", 1],
  ];
  const [name, size] = units.find(([, s]) => secs >= s) ?? units[units.length - 1];
  const value = Number((secs / size).toFixed(1));
  return `${value} ${value === 1 ? name : `${name}s`}`;
}

/** Countdown clock: 83 -> "1:23", 3725 -> "1:02:05". */
export function formatClock(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const pad = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3_600);
  const m = Math.floor((s % 3_600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

export const shortKey =(key: string) => (key.length > 10 ? `${key.slice(0, 4)}…${key.slice(-4)}` : key);
