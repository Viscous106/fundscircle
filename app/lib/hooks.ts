"use client";

import { useConnection } from "@solana/wallet-adapter-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { fetchCircle, fetchCircles, fetchMembers, fetchVaultBalance } from "@/lib/program";

/** Whole seconds since the epoch, ticking once a second (for countdowns). */
export function useNowSec() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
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
