"use client";

import dynamic from "next/dynamic";

// The wallet button reads browser-only state, so it renders on the client only (avoids a hydration mismatch).
const WalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton), {
  ssr: false,
  loading: () => <span className="inline-block h-10 w-36 rounded-lg bg-wash" aria-hidden="true" />,
});

export function WalletButton() {
  return <WalletMultiButton />;
}
