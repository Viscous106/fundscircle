// Drives the real web app end to end in headless Chrome with two stand-in wallets (Wallet Standard wallets backed by
// throwaway keys, signing with the browser's own Ed25519): connect, get test tokens, create a 2-member circle, both
// join, pay, pay out, claim, for two rounds. Needs the dev server running (APP_URL, default http://localhost:3000),
// the deployer key (to fund the wallets with devnet SOL) and the faucet key (used by the app's /api/faucet route).
//   ./node_modules/.bin/tsx e2e-ui.ts
import { LAMPORTS_PER_SOL, Keypair, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { ROOT, getEnv } from "./lib.js";

const APP = process.env.APP_URL ?? "http://localhost:3000";
const OUT = process.env.SHOTS ?? path.join(ROOT, "scripts/e2e-shots");
fs.mkdirSync(OUT, { recursive: true });
const { connection, payer } = getEnv();

/** A Wallet Standard wallet that signs with a given ed25519 seed, injected before the app loads. */
function walletScript(kp: Keypair): string {
  return `(() => {
    const seed = new Uint8Array(${JSON.stringify(Array.from(kp.secretKey.slice(0, 32)))});
    const pub = new Uint8Array(${JSON.stringify(Array.from(kp.publicKey.toBytes()))});
    const pkcs8 = new Uint8Array(48);
    pkcs8.set([0x30,0x2e,0x02,0x01,0x00,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x04,0x22,0x04,0x20], 0);
    pkcs8.set(seed, 16);
    const key = crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, false, ["sign"]);
    const chains = ["solana:mainnet", "solana:devnet", "solana:testnet"];
    const account = {
      address: ${JSON.stringify(kp.publicKey.toBase58())}, publicKey: pub, chains,
      features: ["solana:signTransaction", "solana:signMessage"],
    };
    async function signTx(bytes) {
      bytes = new Uint8Array(bytes);
      let n = 0, shift = 0, i = 0;
      for (;;) { const b = bytes[i++]; n |= (b & 0x7f) << shift; if (!(b & 0x80)) break; shift += 7; }
      const message = bytes.slice(i + n * 64);
      const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, await key, message));
      const out = bytes.slice(); out.set(sig, i); // fee payer = first signature slot
      return out;
    }
    const wallet = {
      version: "1.0.0", name: "Test Wallet", icon: "data:image/svg+xml;base64,PHN2Zy8+", chains, accounts: [account],
      features: {
        "standard:connect": { version: "1.0.0", connect: async () => ({ accounts: [account] }) },
        "standard:disconnect": { version: "1.0.0", disconnect: async () => {} },
        "standard:events": { version: "1.0.0", on: () => () => {} },
        "solana:signTransaction": {
          version: "1.0.0", supportedTransactionVersions: ["legacy", 0],
          signTransaction: async (...inputs) => Promise.all(inputs.map(async (i) => ({ signedTransaction: await signTx(i.transaction) }))),
        },
        "solana:signMessage": { version: "1.0.0", signMessage: async () => { throw new Error("not supported"); } },
      },
    };
    const register = ({ register }) => register(wallet);
    try { window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: register })); } catch {}
    window.addEventListener("wallet-standard:app-ready", (e) => register(e.detail));
  })();`;
}

type Player = { name: string; kp: Keypair; page: Page; problems: string[] };

async function newPlayer(browser: Browser, name: string): Promise<Player> {
  const kp = Keypair.generate();
  const fund = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: kp.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL }),
  );
  await sendAndConfirmTransaction(connection, fund, [payer]);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  await ctx.addInitScript({ content: walletScript(kp) });
  const page = await ctx.newPage();
  page.setDefaultTimeout(90_000);
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`);
  });
  return { name, kp, page, problems };
}

const log = (s: string) => console.log(s);
const short = (k: Keypair) => k.publicKey.toBase58();

async function ensureConnected(p: Player) {
  const select = p.page.getByRole("button", { name: /select wallet/i }).first();
  const connected = p.page.getByRole("button", { name: new RegExp(short(p.kp).slice(0, 4)) }).first();
  await Promise.race([select.waitFor(), connected.waitFor()]);
  if (await select.isVisible()) {
    await select.click();
    await p.page.getByRole("button", { name: /test wallet/i }).click();
    await connected.waitFor();
  }
}

async function press(p: Player, name: RegExp, then: RegExp) {
  await p.page.getByRole("button", { name }).click();
  await p.page.getByText(then).first().waitFor();
}

async function getTokens(p: Player) {
  await p.page.getByRole("button", { name: /get 1,000 test tokens/i }).click();
  await p.page.getByText("You hold 1,000 test tokens.").waitFor();
}

async function shot(p: Player, name: string) {
  await p.page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
}

const exe = execSync("command -v google-chrome").toString().trim();
const browser = await chromium.launch({ executablePath: exe, headless: true });
const started = Date.now();
const all: Player[] = [];

try {
  const a = await newPlayer(browser, "A");
  const b = await newPlayer(browser, "B");
  all.push(a, b);
  log(`wallets: A ${short(a.kp)}  B ${short(b.kp)}`);

  // --- A: connect, get tokens, create a 2-member circle ---------------------------------------------------------------
  await a.page.goto(`${APP}/new`);
  await ensureConnected(a);
  log("A connected through the wallet modal");
  await getTokens(a);
  log("A got 1,000 test tokens from the faucet button");
  await a.page.getByLabel(/Everyone pays each round/).fill("10");
  await a.page.getByLabel("Members").selectOption("2");
  await a.page.getByLabel("Round length").selectOption("30");
  const deposit = await a.page.getByLabel(/Deposit from each member/).inputValue();
  if (deposit !== "10") throw new Error(`deposit did not default to the full guarantee: ${deposit}`);
  await a.page.getByText("Full guarantee").first().waitFor();
  await shot(a, "1-new-circle-form");
  await a.page.getByRole("button", { name: "Create circle" }).click();
  await a.page.waitForURL(/\/circle\//);
  const circleUrl = a.page.url();
  log(`A created the circle: ${circleUrl}`);

  // --- both join -------------------------------------------------------------------------------------------------------
  await ensureConnected(a);
  await shot(a, "2-circle-open-before-join");
  await press(a, /join this circle/i, /^Joined\./);
  log("A joined");
  await b.page.goto(circleUrl);
  await ensureConnected(b);
  await getTokens(b);
  await press(b, /join this circle/i, /^Joined\./);
  log("B joined (circle is now full and running)");

  // --- two rounds: both pay, anyone pays the round out -------------------------------------------------------------
  for (const round of [1, 2]) {
    for (const p of [a, b]) {
      await p.page.getByRole("button", { name: new RegExp(`^Pay 10 tokens for round ${round}$`) }).waitFor();
      await press(p, new RegExp(`^Pay 10 tokens for round ${round}$`), /^Paid\./);
    }
    log(`round ${round}: A and B paid`);
    if (round === 1) await shot(a, "3-round-1-everyone-paid");
    await a.page.getByRole("button", { name: new RegExp(`^Pay out round ${round}$`) }).waitFor();
    await press(a, new RegExp(`^Pay out round ${round}$`), /^Round paid out\./);
    log(`round ${round}: paid out`);
  }

  // --- claim ----------------------------------------------------------------------------------------------------------
  for (const p of [a, b]) {
    await p.page.getByRole("button", { name: /^Claim .* tokens back$/ }).waitFor();
    await press(p, /^Claim .* tokens back$/, /^Claimed\./);
  }
  log("both claimed their deposits");
  await a.page.getByText("Finished").first().waitFor();
  await a.page.getByText("You hold 1,000 test tokens.").waitFor();
  await b.page.getByText("You hold 1,000 test tokens.").waitFor();
  await shot(a, "4-circle-finished");
  log("both wallets are back to exactly 1,000 test tokens");

  const problems = [...a.problems, ...b.problems];
  if (problems.length) log(`browser problems:\n  ${problems.join("\n  ")}`);
  log(`\nOK: the whole app worked end to end in ${Math.round((Date.now() - started) / 1000)}s. Screenshots: ${OUT}`);
} catch (e) {
  console.error("\nE2E FAILED:", String(e).slice(0, 400));
  for (const p of all) {
    const text = await p.page.evaluate(() => document.body.innerText).catch(() => "(page gone)");
    console.error(`--- ${p.name} page (${p.page.url()}):\n${text.slice(0, 900)}\n--- browser problems: ${p.problems.join(" | ") || "none"}`);
    await p.page.screenshot({ path: path.join(OUT, `failure-${p.name}.png`), fullPage: true }).catch(() => {});
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
