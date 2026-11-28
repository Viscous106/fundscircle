"use client";

import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { RPC_URL } from "@/lib/config";
import { connectionConfig } from "@/lib/rpc";
import "@solana/wallet-adapter-react-ui/styles.css";

// No wallet list: installed wallets (Phantom, Solflare, Backpack, ...) announce themselves through the Wallet Standard.
const WALLETS: never[] = [];

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 4_000, retry: 2, refetchOnWindowFocus: false } },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ConnectionProvider endpoint={RPC_URL} config={connectionConfig}>
        <WalletProvider wallets={WALLETS} autoConnect>
          <WalletModalProvider>{children}</WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </QueryClientProvider>
  );
}
