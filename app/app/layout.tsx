import type { Metadata } from "next";
import { Public_Sans, Young_Serif } from "next/font/google";
import { Header } from "@/components/Header";
import { Providers } from "@/components/Providers";
import "./globals.css";

const display = Young_Serif({ variable: "--font-young-serif", subsets: ["latin"], weight: "400" });
const sans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"] });

const DESCRIPTION =
  "Save together with people you trust. A savings circle where the money sits in a Solana program, so nobody can walk off with it.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://fundscircle.vercel.app"),
  title: { default: "fundsCircle", template: "%s · fundsCircle" },
  description: DESCRIPTION,
  openGraph: { title: "fundsCircle", description: DESCRIPTION, siteName: "fundsCircle", type: "website" },
  twitter: { card: "summary_large_image", title: "fundsCircle", description: DESCRIPTION },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-24 sm:px-8">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
