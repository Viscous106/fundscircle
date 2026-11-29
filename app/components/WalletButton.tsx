"use client";

import dynamic from "next/dynamic";

// The wallet button reads browser-only state, so it renders on the client only (avoids a hydration mismatch).
const BaseWalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.BaseWalletMultiButton), {
  ssr: false,
  loading: () => <span className="inline-block h-10 w-36 rounded-lg bg-wash" aria-hidden="true" />,
});

const LABELS = {
  "change-wallet": "Change wallet",
  connecting: "Connecting…",
  "copy-address": "Copy address",
  copied: "Copied",
  disconnect: "Disconnect",
  "has-wallet": "Connect wallet",
  "no-wallet": "Connect wallet",
};

export function WalletButton() {
  return <BaseWalletMultiButton labels={LABELS} />;
}
