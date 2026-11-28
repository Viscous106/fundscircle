import Link from "next/link";
import { WalletButton } from "@/components/WalletButton";

export function Header() {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
      <Link href="/" className="flex items-center gap-2.5" aria-label="fundsCircle home">
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="11" fill="none" stroke="var(--ink)" strokeWidth="2.5" />
          <circle cx="14" cy="3" r="3.4" fill="var(--coin)" stroke="var(--ink)" strokeWidth="1.5" />
        </svg>
        <span className="font-display text-xl leading-none">fundsCircle</span>
      </Link>
      <div className="flex items-center gap-4">
        <Link href="/new" className="hidden rounded-lg border border-ink px-4 py-2 text-sm font-semibold hover:bg-wash sm:inline">
          Start a circle
        </Link>
        <span className="hidden text-sm text-ink-soft md:inline">Devnet, test tokens only</span>
        <WalletButton />
      </div>
    </header>
  );
}
