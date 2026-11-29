import { SeatGlyph } from "@/components/Ring";
import { legendStates, seatLabel } from "@/lib/ring";
import type { CircleStatus } from "@/lib/circle";

/** Explains the seat symbols under the ring, only for the states this circle can actually show. */
export function RingLegend({ status }: { status: CircleStatus }) {
  return (
    <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-ink-soft" aria-label="What the seats mean">
      {legendStates(status).map((state) => (
        <li key={state} className="flex items-center gap-2">
          <svg width="24" height="24" viewBox="-22 -22 44 44" aria-hidden="true">
            <SeatGlyph seat={{ slot: 1, state }} x={0} y={0} r={14} sw={1} compact={false} hideNumber />
          </svg>
          {seatLabel(state)}
        </li>
      ))}
    </ul>
  );
}
