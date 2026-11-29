"use client";

import { useEffect, useState } from "react";
import type { Seat, SeatState } from "@/lib/ring";

const ARC_RADIUS = 90;
const ARC_LENGTH = 2 * Math.PI * ARC_RADIUS;

type RingProps = {
  seats: Seat[];
  /** Share of the round left, 1 -> 0, or null when no round is running. */
  progress: number | null;
  center?: { big: string; small?: string };
  /** Spoken summary for screen readers. */
  label: string;
  className?: string;
  /** Small version for list rows: thicker strokes, no numbers, no centre text. */
  compact?: boolean;
};

const INK = "var(--ink)";
const PAPER = "var(--paper)";

export function SeatGlyph({
  seat,
  x,
  y,
  r,
  sw,
  compact,
  hideNumber = false,
}: {
  seat: Seat;
  x: number;
  y: number;
  r: number;
  sw: number;
  compact: boolean;
  hideNumber?: boolean;
}) {
  const common = { cx: 0, cy: 0 };
  const number = !compact && !hideNumber && (
    <text textAnchor="middle" dominantBaseline="central" fontSize={r * 0.78} fontWeight={700} fill={INK}>
      {seat.slot}
    </text>
  );
  const tick = (
    <path d="M -6 0.5 L -2 4.5 L 6.5 -4.5" fill="none" stroke={PAPER} strokeWidth={2.6 * sw} strokeLinecap="round" strokeLinejoin="round" />
  );

  let body;
  switch (seat.state as SeatState) {
    case "empty":
      body = <circle {...common} r={r} fill="none" stroke="var(--line)" strokeWidth={2 * sw} strokeDasharray={`${3 * sw} ${3 * sw}`} />;
      break;
    case "joined":
      body = (
        <>
          <circle {...common} r={r} fill="var(--wash)" stroke={INK} strokeWidth={2 * sw} />
          {number}
        </>
      );
      break;
    case "turn":
      body = (
        <>
          <circle {...common} r={r + 3} fill="var(--coin)" stroke={INK} strokeWidth={2.5 * sw} />
          {number}
        </>
      );
      break;
    case "paid":
    case "done":
      body = (
        <>
          <circle {...common} r={r} fill="var(--moss)" stroke="var(--moss)" strokeWidth={2 * sw} />
          {!compact && tick}
        </>
      );
      break;
    case "missed":
      body = (
        <>
          <circle {...common} r={r} fill={PAPER} stroke="var(--madder)" strokeWidth={2.5 * sw} />
          {!compact && (
            <path d="M -4.5 -4.5 L 4.5 4.5 M 4.5 -4.5 L -4.5 4.5" stroke="var(--madder)" strokeWidth={2.6 * sw} strokeLinecap="round" />
          )}
        </>
      );
      break;
    default:
      body = (
        <>
          <circle {...common} r={r} fill={PAPER} stroke="var(--ink-soft)" strokeWidth={2 * sw} />
          {number}
        </>
      );
  }
  return <g transform={`translate(${x} ${y})`}>{body}</g>;
}

export function Ring({ seats, progress, center, label, className, compact = false }: RingProps) {
  const target = progress ?? 0;
  const [shown, setShown] = useState(0);
  // Start the arc empty and let it ease to its value, so it draws in once on load and then ticks down smoothly.
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(id);
  }, [target]);

  const n = seats.length;
  const seatRadius = n <= 4 ? 18 : n === 5 ? 16 : 15;
  const orbit = 66;
  const sw = compact ? 2.6 : 1;

  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label={label}>
      <circle cx="100" cy="100" r={ARC_RADIUS} fill="none" stroke="var(--line)" strokeWidth={compact ? 6 : 4} />
      {progress !== null && (
        <circle
          className="ring-arc"
          cx="100"
          cy="100"
          r={ARC_RADIUS}
          fill="none"
          stroke={shown < 0.2 ? "var(--madder)" : INK}
          strokeWidth={compact ? 6 : 4}
          strokeLinecap="round"
          strokeDasharray={ARC_LENGTH}
          strokeDashoffset={ARC_LENGTH * (1 - shown)}
          transform="rotate(-90 100 100)"
        />
      )}
      {seats.map((seat, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        return (
          <SeatGlyph
            key={seat.slot}
            seat={seat}
            x={100 + orbit * Math.cos(angle)}
            y={100 + orbit * Math.sin(angle)}
            r={seatRadius}
            sw={sw}
            compact={compact}
          />
        );
      })}
      {!compact && center && (
        <>
          <text
            x="100"
            y={center.small ? 96 : 104}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-young-serif), serif"
            fontSize={center.big.length > 6 ? 24 : 32}
            fill={INK}
            style={{ fontVariantNumeric: "lining-nums" }}
          >
            {center.big}
          </text>
          {center.small && (
            <text x="100" y="128" textAnchor="middle" fontSize="10.5" fill="var(--ink-soft)">
              {center.small}
            </text>
          )}
        </>
      )}
    </svg>
  );
}
