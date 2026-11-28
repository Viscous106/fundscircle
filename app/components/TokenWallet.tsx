"use client";

import { useQueryClient, useMutation } from "@tanstack/react-query";
import { MINT } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { FAUCET_AMOUNT, shouldMint } from "@/lib/faucet";
import { requestFaucet } from "@/lib/faucet-client";
import { formatTokens } from "@/lib/circle";
import { useTokenBalance } from "@/lib/hooks";

/** The connected wallet's test-token balance, with a button to top it up from the faucet when it runs low. */
export function TokenWallet({ owner }: { owner: string }) {
  const balance = useTokenBalance(MINT, owner);
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["tokens", owner] });

  const faucet = useMutation({
    mutationFn: () => requestFaucet(owner),
    onSuccess: () => {
      refresh();
      setTimeout(refresh, 4_000); // the public RPC can lag a moment behind the transaction
    },
  });

  const have = balance.data;
  const low = have !== undefined && shouldMint(have);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <span className="num text-ink-soft">
        {have === undefined ? "Checking your test tokens…" : `You hold ${formatTokens(have)} test tokens.`}
      </span>
      {low && (
        <button
          type="button"
          onClick={() => faucet.mutate()}
          disabled={faucet.isPending}
          className="rounded-lg border border-ink px-3 py-1.5 font-semibold hover:bg-wash disabled:opacity-60"
        >
          {faucet.isPending ? "Sending…" : `Get ${formatTokens(FAUCET_AMOUNT)} test tokens`}
        </button>
      )}
      {faucet.isSuccess && !faucet.data.minted && <span className="text-ink-soft">You already have enough.</span>}
      {faucet.isError && (
        <span role="alert" className="text-madder">
          {explainError(faucet.error)}
        </span>
      )}
    </div>
  );
}
