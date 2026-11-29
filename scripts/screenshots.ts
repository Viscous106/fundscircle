// Takes the README / submission screenshots of the running app (docs/images/). Needs the dev server on APP_URL and
// the circle addresses to photograph, passed as env vars (see docs/DEMO.md):
//   ACTIVE=<circle in the middle of a round>  MISSED=<circle past its deadline with an unpaid member>
//   FINISHED=<finished circle>  ./node_modules/.bin/tsx screenshots.ts
import { LAMPORTS_PER_SOL, Keypair, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { ROOT, getEnv } from "./lib.js";
import { walletScript } from "./wallet-mock.js";

const APP = process.env.APP_URL ?? "http://localhost:3000";
const OUT = path.join(ROOT, "docs/images");
fs.mkdirSync(OUT, { recursive: true });
const { connection, payer } = getEnv();
const need = (k: string) => process.env[k] ?? (() => { throw new Error(`set ${k}=<circle address>`); })();

const browser = await chromium.launch({ executablePath: execSync("command -v google-chrome").toString().trim(), headless: true });

async function shoot(name: string, url: string, width: number, settleText: RegExp | string, ctxSetup?: (ctx: import("playwright-core").BrowserContext) => Promise<void>) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 600 ? 900 : 844 }, deviceScaleFactor: 2 });
  await ctxSetup?.(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(url);
  await page.addStyleTag({ content: "nextjs-portal { display: none !important }" }); // hide the dev-mode badge
  await page.getByText(settleText).first().waitFor();
  // Wait for real data: no skeleton, and no cell that is still just the "…" loading placeholder.
  await page.waitForFunction(
    () =>
      !document.querySelector('[aria-busy="true"]') &&
      ![...document.querySelectorAll("tbody td, dd")].some((cell) => cell.textContent?.trim() === "…"),
  );
  await page.waitForTimeout(2500); // let the ring's arc finish drawing in
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  console.log("saved", name);
  await ctx.close();
  return page;
}

await shoot("home", `${APP}/`, 1440, /tokens each round/);
await shoot("circle-active", `${APP}/circle/${need("ACTIVE")}`, 1440, /This round ends in/);
await shoot("circle-active-mobile", `${APP}/circle/${need("ACTIVE")}`, 390, /This round ends in/);
await shoot("circle-missed", `${APP}/circle/${need("MISSED")}`, 1440, /Time is up/);
await shoot("circle-finished", `${APP}/circle/${need("FINISHED")}`, 1440, "Finished");

// The create form as a connected wallet sees it: stand-in wallet + a few test tokens.
const kp = Keypair.generate();
await sendAndConfirmTransaction(
  connection,
  new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: kp.publicKey, lamports: 0.02 * LAMPORTS_PER_SOL })),
  [payer],
);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await ctx.addInitScript({ content: walletScript(kp) });
const page = await ctx.newPage();
page.setDefaultTimeout(60_000);
await page.goto(`${APP}/new`);
await page.addStyleTag({ content: "nextjs-portal { display: none !important }" });
await page.getByRole("button", { name: /connect wallet/i }).first().click();
await page.getByRole("button", { name: /test wallet/i }).click();
await page.getByRole("button", { name: /get 1,000 test tokens/i }).click();
await page.getByText("You hold 1,000 test tokens.").waitFor();
await page.screenshot({ path: path.join(OUT, "new-circle.png"), fullPage: true });
console.log("saved new-circle");
await ctx.close();
await browser.close();
