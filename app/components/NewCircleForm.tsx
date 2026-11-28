"use client";

import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CoverageBadge } from "@/components/CoverageBadge";
import { TokenWallet } from "@/components/TokenWallet";
import { WalletButton } from "@/components/WalletButton";
import { parseTokens, validateNewCircle } from "@/lib/actions";
import { formatTokens, fullGuaranteeDeposit } from "@/lib/circle";
import { MINT } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { fetchCircle } from "@/lib/program";
import { createCircle } from "@/lib/tx";

const ROUND_LENGTHS: [number, string][] = [
  [30, "30 seconds, to try it out"],
  [3_600, "1 hour"],
  [86_400, "1 day"],
  [604_800, "1 week"],
  [2_592_000, "30 days"],
];

const plain = (raw: bigint) => formatTokens(raw).replace(/,/g, "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const field = "mt-1 w-full max-w-xs rounded-lg border border-line bg-paper px-3 py-2";

export function NewCircleForm() {
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [contribution, setContribution] = useState("100");
  const [members, setMembers] = useState(4);
  const [roundSecs, setRoundSecs] = useState(86_400);
  const [deposit, setDeposit] = useState("300");
  const [depositEdited, setDepositEdited] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  // Until the creator types their own deposit, keep it at the full guarantee for the current settings.
  const syncDeposit = (nextContribution: string, nextMembers: number) => {
    if (depositEdited) return;
    const c = parseTokens(nextContribution);
    if (c !== null && c > 0n) setDeposit(plain(fullGuaranteeDeposit(c, nextMembers)));
  };

  const create = useMutation({
    mutationFn: async () => {
      if (!wallet) throw new Error("Connect a wallet first.");
      const result = validateNewCircle({ contribution, members, deposit, roundSecs });
      if (!result.ok) {
        setErrors(result.errors);
        throw new Error("__invalid__");
      }
      setErrors({});
      const { circle } = await createCircle(connection, wallet, result.value, MINT);
      // The public RPC can lag a moment: wait until the new circle is readable before opening its page.
      for (let i = 0; i < 15; i++) {
        if (await fetchCircle(connection, circle)) break;
        await sleep(1_500);
      }
      return circle;
    },
    onSuccess: (circle) => {
      queryClient.invalidateQueries({ queryKey: ["circles"] });
      router.push(`/circle/${circle}`);
    },
  });

  const parsedC = parseTokens(contribution);
  const parsedD = parseTokens(deposit);
  const showCoverage = parsedC !== null && parsedC > 0n && parsedD !== null;
  const fullDeposit = parsedC !== null && parsedC > 0n ? fullGuaranteeDeposit(parsedC, members) : null;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  const failure = create.isError && create.error.message !== "__invalid__" ? explainError(create.error) : null;

  return (
    <form onSubmit={onSubmit} className="max-w-xl space-y-7 py-10 md:py-14" noValidate>
      <div>
        <h1 className="font-display text-4xl">Start a circle</h1>
        <p className="mt-3 max-w-[56ch] text-ink-soft">
          Pick how much everyone pays, how many people are in, and how long each round lasts. After you create it, share the
          link so your group can join.
        </p>
      </div>

      <div>
        <label htmlFor="contribution" className="block font-semibold">
          Everyone pays each round (test tokens)
        </label>
        <input
          id="contribution"
          inputMode="decimal"
          value={contribution}
          onChange={(e) => {
            setContribution(e.target.value);
            syncDeposit(e.target.value, members);
          }}
          aria-invalid={!!errors.contribution}
          aria-describedby={errors.contribution ? "contribution-error" : undefined}
          className={`num ${field}`}
        />
        {errors.contribution && (
          <p id="contribution-error" role="alert" className="mt-1 text-sm text-madder">
            {errors.contribution}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="members" className="block font-semibold">
          Members
        </label>
        <select
          id="members"
          value={members}
          onChange={(e) => {
            const n = Number(e.target.value);
            setMembers(n);
            syncDeposit(contribution, n);
          }}
          className={field}
        >
          {[2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n} members
            </option>
          ))}
        </select>
        <p className="mt-1 text-sm text-ink-soft">Each member receives the pot once, in the order they join.</p>
      </div>

      <div>
        <label htmlFor="roundSecs" className="block font-semibold">
          Round length
        </label>
        <select id="roundSecs" value={roundSecs} onChange={(e) => setRoundSecs(Number(e.target.value))} className={field}>
          {ROUND_LENGTHS.map(([secs, label]) => (
            <option key={secs} value={secs}>
              {label}
            </option>
          ))}
        </select>
        {errors.roundSecs && (
          <p role="alert" className="mt-1 text-sm text-madder">
            {errors.roundSecs}
          </p>
        )}
        <p className="mt-1 text-sm text-ink-soft">A round ends when everyone has paid, or when this much time has passed.</p>
      </div>

      <div>
        <label htmlFor="deposit" className="block font-semibold">
          Deposit from each member (test tokens)
        </label>
        <input
          id="deposit"
          inputMode="decimal"
          value={deposit}
          onChange={(e) => {
            setDeposit(e.target.value);
            setDepositEdited(true);
          }}
          aria-invalid={!!errors.deposit}
          aria-describedby="deposit-help"
          className={`num ${field}`}
        />
        {errors.deposit && (
          <p role="alert" className="mt-1 text-sm text-madder">
            {errors.deposit}
          </p>
        )}
        <div id="deposit-help" className="mt-2 space-y-2 text-sm text-ink-soft">
          {showCoverage && <CoverageBadge contribution={parsedC!} deposit={parsedD!} members={members} />}
          <p className="max-w-[60ch]">
            The deposit is locked while the circle runs. If a member misses a payment, their deposit pays their share, so the
            others still get the full pot. A deposit of {fullDeposit !== null ? `${formatTokens(fullDeposit)} tokens` : "contribution × (members − 1)"}{" "}
            covers every payment someone could miss. A smaller one locks less money but leaves the others exposed.
          </p>
          {depositEdited && fullDeposit !== null && (
            <button
              type="button"
              onClick={() => {
                setDeposit(plain(fullDeposit));
                setDepositEdited(false);
              }}
              className="font-semibold text-ink underline underline-offset-4"
            >
              Use the full guarantee
            </button>
          )}
        </div>
      </div>

      {wallet ? (
        <div className="space-y-4">
          <TokenWallet owner={wallet.publicKey.toBase58()} />
          <button
            type="submit"
            disabled={create.isPending}
            className="rounded-lg bg-ink px-6 py-3 font-semibold text-paper disabled:opacity-60"
          >
            {create.isPending ? "Creating…" : "Create circle"}
          </button>
          {failure && (
            <p role="alert" className="text-sm text-madder">
              {failure}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <p className="text-ink-soft">Connect a wallet to create a circle.</p>
          <WalletButton />
        </div>
      )}
    </form>
  );
}
