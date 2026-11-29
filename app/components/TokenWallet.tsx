"use client";

import { useQueryClient, useMutation } from "@tanstack/react-query";
import { MINT } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { FAUCET_AMOUNT, SOL_DRIP_LAMPORTS, formatSol, needsFunds } from "@/lib/faucet";
import { requestFaucet } from "@/lib/faucet-client";
import { formatTokens } from "@/lib/circle";
import { useSolBalance, useTokenBalance } from "@/lib/hooks";

const SOL_FAUCET = "https://faucet.solana.com";

/** What the connected wallet holds (test tokens and the SOL that pays fees), with one button to get what's missing. */
export function TokenWallet({ owner }: { owner: string }) {
  const tokens = useTokenBalance(MINT, owner);
  const sol = useSolBalance(owner);
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["tokens", owner] });
    queryClient.invalidateQueries({ queryKey: ["sol", owner] });
  };

  const faucet = useMutation({
    mutationFn: () => requestFaucet(owner),
    onSuccess: () => {
      refresh();
      setTimeout(refresh, 4_000); // the public RPC can lag a moment behind the transaction
    },
  });

  const needs = needsFunds(tokens.data, sol.data);
  const label =
    needs.tokens && needs.sol
      ? `Get ${formatTokens(FAUCET_AMOUNT)} test tokens and SOL`
      : needs.sol
        ? "Get devnet SOL"
        : `Get ${formatTokens(FAUCET_AMOUNT)} test tokens`;

  const sent = faucet.data
    ? [faucet.data.minted && `${formatTokens(FAUCET_AMOUNT)} test tokens`, faucet.data.sol === "send" && `${formatSol(SOL_DRIP_LAMPORTS)} SOL`].filter(Boolean)
    : [];
  const solStuck = needs.sol && faucet.isSuccess && (faucet.data.sol === "faucet-empty" || faucet.data.sol === "failed");

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="num text-ink-soft">
          {tokens.data === undefined ? "Checking your test tokens…" : `You hold ${formatTokens(tokens.data)} test tokens.`}
        </span>
        {sol.data !== undefined && (
          <span className={`num ${needs.sol ? "text-madder" : "text-ink-soft"}`}>
            {needs.sol
              ? `${formatSol(sol.data)} SOL: not enough for network fees.`
              : `${formatSol(sol.data)} SOL for network fees.`}
          </span>
        )}
        {(needs.tokens || needs.sol) && (
          <button
            type="button"
            onClick={() => faucet.mutate()}
            disabled={faucet.isPending}
            className="rounded-lg border border-ink px-3 py-1.5 font-semibold hover:bg-wash disabled:opacity-60"
          >
            {faucet.isPending ? "Sending…" : label}
          </button>
        )}
      </div>
      {sent.length > 0 && <p className="text-moss">Sent {sent.join(" and ")}.</p>}
      {faucet.isSuccess && sent.length === 0 && !solStuck && <p className="text-ink-soft">You already have enough.</p>}
      {solStuck && (
        <p className="text-ink-soft">
          Our SOL supply is empty right now. Get devnet SOL from{" "}
          <a href={SOL_FAUCET} target="_blank" rel="noreferrer" className="font-semibold text-ink underline underline-offset-4">
            faucet.solana.com
          </a>
          , then come back.
        </p>
      )}
      {faucet.isError && (
        <p role="alert" className="text-madder">
          {explainError(faucet.error)}
        </p>
      )}
    </div>
  );
}
