import { coverage } from "@/lib/circle";

export function CoverageBadge({ contribution, deposit, members }: { contribution: bigint; deposit: bigint; members: number }) {
  const c = coverage(contribution, deposit, members);
  const text = c.full ? "Full guarantee" : `Covers ${c.covered} of ${c.needed} missed payments`;
  const hint = c.full
    ? "Each member's deposit covers every payment they could miss, so nobody else can lose money."
    : `Each member's deposit covers up to ${c.covered} of their own missed payments. Beyond that, the others share the loss.`;

  return (
    <span title={hint} className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-paper px-2.5 py-0.5 text-sm">
      <span className="size-2 rounded-full" style={{ background: c.full ? "var(--moss)" : "var(--madder)" }} aria-hidden="true" />
      {text}
    </span>
  );
}
