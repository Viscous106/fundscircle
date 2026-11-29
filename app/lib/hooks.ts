"use client";

import { useConnection } from "@solana/wallet-adapter-react";
import { useQuery } from "@tanstack/react-query";
import { PublicKey } from "@solana/web3.js";
import { useEffect, useState } from "react";
import { fetchCircle, fetchCircles, fetchMembers, fetchVaultBalance } from "@/lib/program";
import { tokenAccountOf } from "@/lib/tx";

/** Whole seconds since the epoch, ticking once a second (for countdowns). */
export function useNowSec() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** The wallet's balance of the circle token (0 when it has no token account yet). */
export function useTokenBalance(mint: string, owner: string | undefined) {
  const { connection } = useConnection();
  return useQuery({
    queryKey: ["tokens", owner],
    queryFn: async () => {
      try {
        const { value } = await connection.getTokenAccountBalance(tokenAccountOf(mint, owner!));
        return BigInt(value.amount);
      } catch {
        return 0n; // no token account yet
      }
    },
    enabled: !!owner,
    refetchInterval: 8_000,
  });
}

export function useCircles() {
  const { connection } = useConnection();
  return useQuery({ queryKey: ["circles"], queryFn: () => fetchCircles(connection), refetchInterval: 15_000 });
}

export function useCircle(address: string) {
  const { connection } = useConnection();
  return useQuery({
    queryKey: ["circle", address],
    queryFn: () => fetchCircle(connection, address),
    refetchInterval: 6_000,
  });
}

export function useMembers(address: string | undefined) {
  const { connection } = useConnection();
  return useQuery({
    queryKey: ["members", address],
    queryFn: () => fetchMembers(connection, address!),
    enabled: !!address,
    refetchInterval: 6_000,
  });
}

export function useVaultBalance(address: string | undefined) {
  const { connection } = useConnection();
  return useQuery({
    queryKey: ["vault", address],
    queryFn: () => fetchVaultBalance(connection, address!),
    enabled: !!address,
    refetchInterval: 6_000,
  });
}

/** The wallet's SOL balance in lamports (it pays rent and fees). */
export function useSolBalance(owner: string | undefined) {
  const { connection } = useConnection();
  return useQuery({
    queryKey: ["sol", owner],
    queryFn: () => connection.getBalance(new PublicKey(owner!)),
    enabled: !!owner,
    refetchInterval: 8_000,
  });
}
