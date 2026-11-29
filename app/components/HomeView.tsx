"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CoverageBadge } from "@/components/CoverageBadge";
import { Ring } from "@/components/Ring";
import { createdSince, formatTokens, listOrder, shortKey, statusText, type CircleView } from "@/lib/circle";
import { LIST_SINCE_MS } from "@/lib/config";
import { useCircles, useMembers, useNowSec } from "@/lib/hooks";
import { viewState } from "@/lib/view-state";
import { describeRing, ringCenter, roundProgress, seatStates, seatsFromCounts } from "@/lib/ring";

function Featured({ circle }: { circle: CircleView }) {
  const members = useMembers(circle.address);
  const now = useNowSec();
  const seats = members.data ? seatStates(circle, members.data, now) : seatsFromCounts(circle);

  return (
    <figure className="mx-auto w-full max-w-[420px]">
      <Ring
        seats={seats}
        progress={roundProgress(circle, now)}
        center={ringCenter(circle)}
        label={describeRing(circle, seats)}
        className="w-full"
      />
      <figcaption className="mt-3 flex items-baseline justify-between gap-4 text-sm text-ink-soft">
        <span>{statusText(circle)}</span>
        <Link href={`/circle/${circle.address}`} className="font-semibold text-ink underline underline-offset-4">
          Open this circle
        </Link>
      </figcaption>
    </figure>
  );
}

function EmptyRing() {
  const seats = Array.from({ length: 4 }, (_, i) => ({ slot: i + 1, state: "empty" as const }));
  return (
    <div className="mx-auto w-full max-w-[420px]">
      <Ring seats={seats} progress={null} center={{ big: "…" }} label="A circle with four open seats" className="w-full" />
    </div>
  );
}

function Row({ circle }: { circle: CircleView }) {
  const seats = seatsFromCounts(circle);
  return (
    <li>
      <Link
        href={`/circle/${circle.address}`}
        className="-mx-2 grid grid-cols-[48px_1fr] items-center gap-x-4 gap-y-2 rounded-lg border-t border-line px-2 py-4 hover:bg-wash sm:grid-cols-[48px_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.3fr)]"
      >
        <Ring seats={seats} progress={null} label={statusText(circle)} className="size-12" compact />
        <div>
          <div className="font-medium">Circle {shortKey(circle.address)}</div>
          <div className="text-sm text-ink-soft">{statusText(circle)}</div>
        </div>
        <div className="num col-start-2 sm:col-auto">
          <div>{formatTokens(circle.contribution)} tokens each round</div>
          <div className="text-sm text-ink-soft">{circle.maxMembers} members</div>
        </div>
        <div className="col-start-2 sm:col-auto">
          <CoverageBadge contribution={circle.contribution} deposit={circle.deposit} members={circle.maxMembers} />
        </div>
      </Link>
    </li>
  );
}

const STEPS = [
  {
    title: "Join and lock a deposit",
    text: "Everyone in the circle puts a deposit into the program's vault. Nobody holds the pot, not even the person who started it.",
  },
  {
    title: "Pay each round, one member collects",
    text: "Each round everyone pays in and the whole pot goes to the next seat, in the order people joined. Everyone gets a turn.",
  },
  {
    title: "Missed payments are covered",
    text: "If someone doesn't pay, their deposit covers their share, so the member collecting still gets the full pot.",
  },
];

function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="border-t border-line py-10">
      <h2 id="how-heading" className="font-display text-2xl">
        How a circle works
      </h2>
      <ol className="mt-6 grid gap-8 md:grid-cols-3 md:gap-10">
        {STEPS.map((step, i) => (
          <li key={step.title} className="grid grid-cols-[2rem_1fr] gap-x-3">
            <span className="font-display text-2xl leading-none text-ink-soft" aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="mt-1.5 text-ink-soft">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-8 max-w-[64ch] text-ink-soft">
        Trying it? Use a wallet set to <strong className="font-semibold text-ink">Devnet</strong> (Phantom, Solflare or Backpack). When you
        connect, we send test tokens and a little SOL for network fees.
      </p>
    </section>
  );
}

export function HomeView() {
  const all = useCircles();
  const visible = useMemo(() => (all.data ? createdSince(all.data, LIST_SINCE_MS) : undefined), [all.data]);
  const ordered = useMemo(() => (visible ? listOrder(visible) : undefined), [visible]);
  const [showFinished, setShowFinished] = useState(false);
  const running = ordered?.filter((c) => c.status !== "completed");
  const finished = ordered?.filter((c) => c.status === "completed") ?? [];
  const shown = showFinished ? ordered : running;
  const circles = { ...all, data: ordered };
  const featured = useMemo(() => ordered?.find((c) => c.status === "active") ?? ordered?.[0], [ordered]);

  return (
    <>
      <section className="grid items-center gap-10 py-8 md:grid-cols-[1fr_minmax(280px,420px)] md:gap-16 md:py-16">
        <div>
          <h1 className="font-display text-4xl leading-[1.1] sm:text-5xl">Save together. Everyone gets the whole pot once.</h1>
          <p className="mt-5 max-w-[52ch] text-lg text-ink-soft">
            A savings circle where the money sits in a Solana program instead of in someone&apos;s pocket. Each round everyone
            pays in and one member receives the pot. If a member misses a payment, their deposit covers it.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/new" className="rounded-lg bg-ink px-5 py-3 font-semibold text-paper">
              Start a circle
            </Link>
            <a href="#circles" className="font-semibold underline underline-offset-4">
              Browse circles
            </a>
          </div>
        </div>
        {featured ? <Featured circle={featured} /> : <EmptyRing />}
      </section>

      <HowItWorks />

      <section id="circles" aria-labelledby="circles-heading" className="border-t border-line pt-10">
        <h2 id="circles-heading" className="font-display text-2xl">
          Circles on devnet
        </h2>
        {circles.isPending && (
          <div className="mt-4" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="mb-3 h-16 rounded-lg bg-wash" />
            ))}
          </div>
        )}
        {viewState(all) === "error" && (
          <p className="mt-4 max-w-[60ch]">
            Couldn&apos;t load circles from the devnet RPC. The free endpoint rate-limits busy clients, so this usually clears up on a
            retry.{" "}
            <button onClick={() => circles.refetch()} className="font-semibold underline underline-offset-4">
              Try again
            </button>
          </p>
        )}
        {circles.data && circles.data.length === 0 && <p className="mt-4 text-ink-soft">No circles on devnet yet.</p>}
        {shown && shown.length === 0 && finished.length > 0 && (
          <p className="mt-4 text-ink-soft">No circles are open or running right now.</p>
        )}
        {shown && shown.length > 0 && (
          <ul className="mt-4 border-b border-line">
            {shown.map((c) => (
              <Row key={c.address} circle={c} />
            ))}
          </ul>
        )}
        {finished.length > 0 && (
          <button
            type="button"
            onClick={() => setShowFinished((v) => !v)}
            aria-expanded={showFinished}
            className="mt-5 font-semibold underline underline-offset-4"
          >
            {showFinished ? "Hide finished circles" : `Show ${finished.length} finished ${finished.length === 1 ? "circle" : "circles"}`}
          </button>
        )}
      </section>
    </>
  );
}
