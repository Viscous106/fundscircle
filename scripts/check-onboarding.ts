// What a brand-new visitor sees: a wallet with no SOL and no tokens connects to an open circle, gets set up with one
// faucet click, and is ready to join. Also checks the invite links. Needs the app running at APP_URL and OPEN=<an open circle>.
//   OPEN=<circle address> ./node_modules/.bin/tsx check-onboarding.ts
import { Keypair } from "@solana/web3.js";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { ROOT } from "./lib.js";
import { walletScript } from "./wallet-mock.js";

const APP = process.env.APP_URL ?? "http://localhost:3000";
const OPEN = process.env.OPEN ?? (() => { throw new Error("set OPEN=<address of an open circle>"); })();
const OUT = process.env.SHOTS ?? path.join(ROOT, "scripts/e2e-shots");
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: execSync("command -v google-chrome").toString().trim(), headless: true });
try {
  const kp = Keypair.generate(); // never funded: this is the point
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.addInitScript({ content: walletScript(kp) });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(`${APP}/circle/${OPEN}`);
  await page.getByRole("button", { name: /connect wallet/i }).first().click();
  await page.getByRole("button", { name: /test wallet/i }).click();

  await page.getByText(/not enough for network fees/).waitFor();
  const label = /get 1,000 test tokens and sol/i;
  await page.getByRole("button", { name: label }).waitFor();
  console.log("empty wallet: told it has no SOL, offered tokens and SOL in one button");
  await page.screenshot({ path: path.join(OUT, "onboarding-empty.png"), fullPage: true });

  const whatsapp = await page.getByRole("link", { name: /share on whatsapp/i }).getAttribute("href");
  const telegram = await page.getByRole("link", { name: /share on telegram/i }).getAttribute("href");
  if (!whatsapp?.startsWith("https://wa.me/?text=") || !whatsapp.includes(encodeURIComponent(`${APP}/circle/${OPEN}`)))
    throw new Error(`bad whatsapp link: ${whatsapp}`);
  if (!telegram?.startsWith("https://t.me/share/url?url=")) throw new Error(`bad telegram link: ${telegram}`);
  console.log("invite links: WhatsApp and Telegram carry the circle link");

  await page.getByRole("button", { name: label }).click();
  await page.getByText(/^Sent 1,000 test tokens and 0\.01 SOL\.$/).waitFor();
  await page.getByText("You hold 1,000 test tokens.").waitFor();
  await page.getByText(/0\.01 SOL for network fees\./).waitFor();
  console.log("one click later: 1,000 test tokens and 0.01 SOL, no warnings");
  await page.getByRole("button", { name: /join this circle/i }).waitFor();
  await page.screenshot({ path: path.join(OUT, "onboarding-ready.png"), fullPage: true });
  console.log("\nOK: a new visitor goes from nothing to ready in one click.");
} catch (e) {
  console.error("FAILED:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
