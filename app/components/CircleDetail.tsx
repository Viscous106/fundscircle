"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ActionsPanel } from "@/components/ActionsPanel";
import { CoverageBadge } from "@/components/CoverageBadge";
import { Ring } from "@/components/Ring";
import { RingLegend } from "@/components/RingLegend";
import { formatClock, formatDuration, formatTokens, secondsLeft, shortKey, statusText } from "@/lib/circle";
import { explorerAddress } from "@/lib/config";
import { useCircle, useMembers, useNowSec, useVaultBalance } from "@/lib/hooks";
import { viewState } from "@/lib/view-state";
import { describeRing, ringCenter, roundProgress, seatLabel, seatStates, seatsFromCounts } from "@/lib/ring";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-1 border-t border-line py-3 sm:grid-cols-[minmax(0,15rem)_1fr]">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="num whitespace-nowrap">{children}</dd>
    </div>
  );
}

function NotFound({ address }: { address: string }) {
  return (
    <div className="py-16">
      <h1 className="font-display text-3xl">That isn&apos;t a fundsCircle circle</h1>
      <p className="mt-3 max-w-[56ch] text-ink-soft">
        {shortKey(address)} doesn&apos;t match any circle on devnet. Check the link, or pick one from the list.
      </p>
      <Link href="/" className="mt-6 inline-block rounded-lg bg-ink px-5 py-3 font-semibold text-paper">
        See all circles
      </Link>
    </div>
  );
}

export function CircleDetail({ address }: { address: string }) {
  const circle = useCircle(address);
  const known = !!circle.data;
  const members = useMembers(known ? address : undefined);
  const vault = useVaultBalance(known ? address : undefined);
  const now = useNowSec();
  const { publicKey } = useWallet();
  const me = publicKey?.toBase58();

  const state = viewState(circle);

  if (state === "loading") {
    return (
      <div className="grid gap-12 py-10 md:grid-cols-[minmax(280px,400px)_1fr]" aria-busy="true">
        <div className="aspect-square rounded-full bg-wash" />
        <div className="space-y-4">
          <div className="h-10 w-2/3 rounded-lg bg-wash" />
          <div className="h-48 rounded-lg bg-wash" />
        </div>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="py-16">
        <h1 className="font-display text-3xl">Couldn&apos;t load this circle</h1>
        <p className="mt-3 max-w-[56ch] text-ink-soft">
          The devnet RPC didn&apos;t answer. The free endpoint rate-limits busy clients, so this usually clears up on a retry.
        </p>
        <button onClick={() => circle.refetch()} className="mt-6 rounded-lg bg-ink px-5 py-3 font-semibold text-paper">
          Try again
        </button>
      </div>
    );
  }

  const c = circle.data;
  if (!c) return <NotFound address={address} />;

  // Until the member list arrives, show seats from the circle's own counts and "…" in the ledger,
  // rather than treating "not loaded yet" as "nobody has joined".
  const membersReady = members.data !== undefined;
  const seats = membersReady ? seatStates(c, members.data, now) : seatsFromCounts(c);
  const left = secondsLeft(c, now);
  const pot = c.contribution * BigInt(c.maxMembers);
  const walletBySlot = new Map((members.data ?? []).map((m) => [m.index + 1, m]));

  return (
    <div className="grid items-start gap-10 py-8 md:grid-cols-[minmax(280px,400px)_1fr] md:gap-16 md:py-12">
      <div className="mx-auto w-full max-w-[400px] md:sticky md:top-8">
        <Ring
          seats={seats}
          progress={roundProgress(c, now)}
          center={ringCenter(c)}
          label={describeRing(c, seats)}
          className="w-full"
        />
        <RingLegend status={c.status} />
      </div>

      <div>
        <h1 className="font-display text-3xl sm:text-4xl">Circle {shortKey(c.address)}</h1>
        <p className="mt-1 text-lg text-ink-soft">{statusText(c)}</p>

        <dl className="mt-8">
          <Fact label="Everyone pays each round">{formatTokens(c.contribution)} tokens</Fact>
          <Fact label="Pot each round">{formatTokens(pot)} tokens</Fact>
          <Fact label="Deposit from each member">
            <span className="mr-3">{formatTokens(c.deposit)} tokens</span>
            <CoverageBadge contribution={c.contribution} deposit={c.deposit} members={c.maxMembers} />
          </Fact>
          <Fact label="In the vault now">{vault.data === undefined ? "…" : `${formatTokens(vault.data)} tokens`}</Fact>
          <Fact label="Round length">{formatDuration(c.roundSecs)}</Fact>
          {c.status === "active" && (
            <Fact label="This round ends in">
              {left > 0 ? formatClock(left) : "Time is up. Anyone can pay this round out."}
            </Fact>
          )}
          <Fact label="Created by">
            <a href={explorerAddress(c.creator)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              {shortKey(c.creator)}
            </a>
          </Fact>
          <Fact label="On the explorer">
            <a href={explorerAddress(c.address)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              {shortKey(c.address)}
            </a>
          </Fact>
        </dl>

        <h2 className="mt-12 font-display text-2xl">Members</h2>
        <table className="mt-3 w-full border-collapse text-left">
          <caption className="sr-only">Members of this circle, in the order they receive the pot</caption>
          <thead>
            <tr className="text-sm text-ink-soft">
              <th scope="col" className="py-2 pr-3 font-normal">Seat</th>
              <th scope="col" className="py-2 pr-3 font-normal">Member</th>
              <th scope="col" className="py-2 pr-3 font-normal">This round</th>
              <th scope="col" className="py-2 text-right font-normal">
                Deposit left<span className="sm:hidden"> (tokens)</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {seats.map((seat) => {
              const m = walletBySlot.get(seat.slot);
              return (
                <tr key={seat.slot} className="border-t border-line">
                  <td className="num py-3 pr-3">{seat.slot}</td>
                  <td className="py-3 pr-3">
                    {m ? (
                      <>
                        <span className="num whitespace-nowrap">{shortKey(m.wallet)}</span>
                        {m.wallet === me && (
                          <span className="ml-2 rounded bg-ink px-1.5 py-0.5 text-xs font-semibold text-paper">You</span>
                        )}
                      </>
                    ) : (
                      <span className="text-ink-soft">{membersReady ? "Waiting for a member" : "…"}</span>
                    )}
                  </td>
                  <td className="py-3 pr-3" style={{ color: seat.state === "missed" ? "var(--madder)" : undefined }}>
                    {!membersReady ? "…" : !m ? "–" : c.status === "open" ? "Joined" : seatLabel(seat.state)}
                  </td>
                  <td className="num py-3 text-right whitespace-nowrap">
                    {!membersReady ? "…" : m ? (
                      <>
                        {formatTokens(m.depositLeft)}
                        <span className="hidden sm:inline"> tokens</span>
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {members.data && <ActionsPanel circle={c} members={members.data} nowSec={now} />}
      </div>
    </div>
  );
}
