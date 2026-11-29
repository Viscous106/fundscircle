"use client";

import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CoverageBadge } from "@/components/CoverageBadge";
import { TokenWallet } from "@/components/TokenWallet";
import { WalletButton } from "@/components/WalletButton";
import { availableActions, tokensNeeded, type Action } from "@/lib/actions";
import { coverage, formatTokens, hasPaid, type CircleView, type MemberView } from "@/lib/circle";
import { explorerTx } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { inviteMessage, telegramLink, whatsappLink } from "@/lib/share";
import { useTokenBalance } from "@/lib/hooks";
import { claimDeposit, contribute, joinCircle, leaveCircle, payout } from "@/lib/tx";

const DONE: Record<string, string> = {
  join: "Joined.",
  leave: "Left the circle. Your deposit is back in your wallet.",
  contribute: "Paid.",
  payout: "Round paid out.",
  claim: "Claimed.",
};

type Outcome = { ok: true; text: string; signature: string } | { ok: false; text: string };

export function ActionsPanel({ circle, members, nowSec }: { circle: CircleView; members: MemberView[]; nowSec: number }) {
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  const queryClient = useQueryClient();
  const me = wallet?.publicKey.toBase58();
  const balance = useTokenBalance(circle.mint, me).data;
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [copied, setCopied] = useState(false);

  const refresh = () => {
    for (const key of [["circle"], ["members"], ["vault"], ["circles"], ["tokens"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };

  const run = useMutation({
    mutationFn: async (action: Action) => {
      if (!wallet) throw new Error("Connect a wallet first.");
      switch (action.kind) {
        case "join":
          return joinCircle(connection, wallet, circle);
        case "leave":
          return leaveCircle(connection, wallet, circle, members);
        case "contribute":
          return contribute(connection, wallet, circle);
        case "payout":
          return payout(connection, wallet, circle, members);
        case "claim":
          return claimDeposit(connection, wallet, circle);
        default:
          throw new Error("Nothing to do.");
      }
    },
    onMutate: () => setOutcome(null),
    onSuccess: (signature, action) => {
      setOutcome({ ok: true, text: DONE[action.kind], signature });
      refresh();
      // The public RPC is load-balanced and can answer from a node a moment behind: read again shortly after.
      setTimeout(refresh, 4_000);
      setTimeout(refresh, 9_000);
    },
    onError: (e) => setOutcome({ ok: false, text: explainError(e) }),
  });

  const inviteUrl = typeof window === "undefined" ? "" : window.location.href;
  const invite = inviteMessage(circle, inviteUrl);
  const actions = availableActions(circle, members, me, nowSec);
  const mine = members.find((m) => m.wallet === me);
  const cover = coverage(circle.contribution, circle.deposit, circle.maxMembers);

  const describe = (a: Action): { label: string; hint: string } => {
    switch (a.kind) {
      case "join":
        return {
          label: "Join this circle",
          hint: `Locks ${formatTokens(circle.deposit)} tokens as your deposit. You pay ${formatTokens(circle.contribution)} tokens each round and get what's left of the deposit back at the end.`,
        };
      case "leave":
        return { label: "Leave this circle", hint: "You get your full deposit back. This only works while the circle is still open." };
      case "contribute":
        return {
          label: `Pay ${formatTokens(circle.contribution)} tokens for round ${circle.currentRound + 1}`,
          hint: `Seat ${circle.currentRound + 1} receives this round's pot.`,
        };
      case "payout": {
        const everyonePaid = members.every((m) => hasPaid(m, circle.currentRound));
        return {
          label: `Pay out round ${circle.currentRound + 1}`,
          hint: everyonePaid
            ? `Everyone has paid. This sends the pot to seat ${circle.currentRound + 1}. Anyone can do it.`
            : `The deadline has passed. This sends the pot to seat ${circle.currentRound + 1}, and covers missed payments from their deposits. Anyone can do it.`,
        };
      }
      case "claim":
        return { label: `Claim ${formatTokens(a.amount)} tokens back`, hint: "Returns what is left of your deposit." };
      default:
        return { label: "", hint: "" };
    }
  };

  const idle =
    circle.status === "active" && mine
      ? "You've paid for this round. The pot goes out once everyone has paid or the deadline passes."
      : circle.status === "active"
        ? "This circle is full and running. Only its members can pay in."
        : circle.status === "completed"
          ? mine
            ? "You've claimed everything you're owed."
            : "This circle has finished."
          : "";

  return (
    <section aria-labelledby="move-heading" className="mt-12 border-t-2 border-ink pt-5">
      <h2 id="move-heading" className="font-display text-2xl">
        Your move
      </h2>

      {me && (
        <div className="mt-3">
          <TokenWallet owner={me} />
        </div>
      )}

      <div className="mt-5 space-y-6">
        {actions.map((action) => {
          if (action.kind === "connect") {
            return (
              <div key="connect" className="flex flex-wrap items-center gap-4">
                <p className="text-ink-soft">Connect a wallet to take part in this circle.</p>
                <WalletButton />
              </div>
            );
          }
          const { label, hint } = describe(action);
          const need = tokensNeeded(circle, action);
          const short = balance !== undefined && balance < need ? need - balance : 0n;
          return (
            <div key={action.kind}>
              <button
                onClick={() => run.mutate(action)}
                disabled={run.isPending || short > 0n}
                className="rounded-lg bg-ink px-5 py-3 font-semibold text-paper disabled:opacity-50"
              >
                {run.isPending && run.variables?.kind === action.kind ? "Confirm in your wallet…" : label}
              </button>
              <p className="mt-2 max-w-[60ch] text-sm text-ink-soft">{hint}</p>
              {short > 0n && (
                <p className="mt-1 text-sm text-madder">You need {formatTokens(short)} more test tokens for this.</p>
              )}
              {action.kind === "join" && !cover.full && (
                <p className="mt-2 flex max-w-[60ch] flex-wrap items-center gap-2 text-sm">
                  <CoverageBadge contribution={circle.contribution} deposit={circle.deposit} members={circle.maxMembers} />
                  <span className="text-ink-soft">If more payments are missed than the deposits cover, members share the loss.</span>
                </p>
              )}
            </div>
          );
        })}
        {me && actions.length === 0 && idle && <p className="text-ink-soft">{idle}</p>}
      </div>

      {circle.status === "open" && (
        <div className="mt-8">
          <p className="mb-3 text-sm text-ink-soft">
            {circle.maxMembers - circle.memberCount} {circle.maxMembers - circle.memberCount === 1 ? "seat is" : "seats are"} still open. Invite your group:
          </p>
          <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(window.location.href).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2_500);
              });
            }}
            className="rounded-lg border border-ink px-4 py-2 text-sm font-semibold hover:bg-wash"
          >
            {copied ? "Link copied" : "Copy link"}
          </button>
          <a
            href={whatsappLink(invite)}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-ink px-4 py-2 text-sm font-semibold hover:bg-wash"
          >
            Share on WhatsApp
          </a>
          <a
            href={telegramLink(inviteUrl, invite)}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-ink px-4 py-2 text-sm font-semibold hover:bg-wash"
          >
            Share on Telegram
          </a>
          </div>
        </div>
      )}

      {outcome && (
        <p role="status" className={`mt-5 text-sm ${outcome.ok ? "text-moss" : "text-madder"}`}>
          {outcome.text}{" "}
          {outcome.ok && (
            <a href={explorerTx(outcome.signature)} target="_blank" rel="noreferrer" className="underline underline-offset-4">
              View transaction
            </a>
          )}
        </p>
      )}
    </section>
  );
}
