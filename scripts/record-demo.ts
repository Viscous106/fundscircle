// Records the demo video as a short film: cold open, three acts, a real circle on devnet, an animated cursor, camera
// pushes and a spotlight. The viewer is one stand-in wallet in the recorded page; Asha, Bayo and Dara are three more
// browsers (same wallet stand-in) that join and pay, and Dara skips round 2 on purpose. A marks.json tells edit-demo.mjs
// which waits to fast-forward and where to put the sound hits.
// Needs the app running (APP_URL, default http://localhost:3100) and the faucet key on that server.
//   ./node_modules/.bin/tsx record-demo.ts
import { Keypair } from "@solana/web3.js";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { walletScript } from "./wallet-mock.js";

const APP = process.env.APP_URL ?? "http://localhost:3100";
const OUT = process.env.OUT ?? "/home/viscous/Viscous/hackathon/demo-video";
const FINISHED = "HgDtRG6Yo9UoyQpPDCxnF2d35nxBJjyLE4MXQu1bxkX9";
const FX = fs.readFileSync(new URL("./demo-fx.js", import.meta.url), "utf8");
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith(".webm")) fs.rmSync(path.join(OUT, f));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const exe = execSync("command -v google-chrome").toString().trim();
const browser: Browser = await chromium.launch({ executablePath: exe, headless: true });
const viewer = Keypair.generate();
const dara = Keypair.generate();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: OUT, size: { width: 1280, height: 720 } } });
await ctx.addInitScript({ content: walletScript(viewer) });
await ctx.addInitScript({ content: FX });
const page: Page = await ctx.newPage();
page.setDefaultTimeout(150_000);
const t0 = Date.now();
const now = () => (Date.now() - t0) / 1000;
const marks: { start: number; end: number }[] = [];
const events: Record<string, number> = {};
const log = (s: string) => console.log(`[${now().toFixed(1)}s] ${s}`);

// --- helpers ----------------------------------------------------------------------------------------------------------
const fx = (name: string, ...args: unknown[]) => page.evaluate(([n, a]) => (window as any).__fx[n](...(a as unknown[])), [name, args] as const).catch(() => {});
let caption = "";
const paint = async () => {
  await page
    .evaluate((text) => {
      let el = document.getElementById("__cap");
      if (!text) return el?.remove();
      if (!el) {
        el = document.createElement("div");
        el.id = "__cap";
        el.style.cssText =
          "position:fixed;left:50%;bottom:30px;transform:translateX(-50%);max-width:1000px;width:max-content;z-index:2147483100;" +
          "background:rgba(10,9,8,.84);color:#fff;font:600 27px/1.35 Georgia,serif;padding:12px 28px;border-radius:6px;" +
          "text-align:center;border-bottom:3px solid #e9a62a;pointer-events:none";
        document.documentElement.appendChild(el);
      }
      el.textContent = text;
    }, caption)
    .catch(() => {});
};
page.on("domcontentloaded", () => void paint());
const say = async (text: string, holdMs = 0) => {
  caption = text;
  await paint();
  if (holdMs) await sleep(holdMs);
};
const fast = async <T>(label: string, fn: () => Promise<T>): Promise<T> => {
  const start = now();
  await fx("badge", `⏩ ${label}`);
  try {
    return await fn();
  } finally {
    marks.push({ start, end: now() });
    await fx("badge", "");
  }
};
async function moveTo(loc: ReturnType<Page["locator"]>) {
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const b = await loc.boundingBox();
  if (!b) return null;
  await fx("cursor", b.x + b.width / 2, b.y + b.height / 2, 700);
  await sleep(850);
  return b;
}
async function clickOn(loc: ReturnType<Page["locator"]>) {
  const b = await moveTo(loc);
  if (b) await fx("ripple", b.x + b.width / 2, b.y + b.height / 2);
  await loc.click();
}
async function press(name: RegExp, then: RegExp) {
  await clickOn(page.getByRole("button", { name }));
  await page.getByText(then).first().waitFor();
}
const ringBox = async () => {
  const b = await page.getByText(/in this round's pot|paid out each round/).first().boundingBox();
  return b ? { x: b.x + b.width / 2, y: b.y - 50 } : { x: 295, y: 330 };
};
async function connect(p: Page, kp: Keypair, visible = false) {
  const btn = p.getByRole("button", { name: /connect wallet/i }).first();
  const connected = p.getByRole("button", { name: new RegExp(kp.publicKey.toBase58().slice(0, 4)) }).first();
  await Promise.race([btn.waitFor(), connected.waitFor()]);
  if (await btn.isVisible()) {
    if (visible) await clickOn(btn);
    else await btn.click();
    const w = p.getByRole("button", { name: /test wallet/i });
    if (visible) await clickOn(w);
    else await w.click();
    await connected.waitFor();
  }
}

// --- the three teammates: real browsers, same app, no video -----------------------------------------------------------
let circleUrl!: (u: string) => void;
const circleUrlP = new Promise<string>((r) => (circleUrl = r));
async function teammate(name: string, kp: Keypair, joinAfterMs: number, skipRound: number) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await c.addInitScript({ content: walletScript(kp) });
  const p = await c.newPage();
  p.setDefaultTimeout(240_000);
  const say2 = (s: string) => log(`  ${name}: ${s}`);
  try {
    await p.goto(APP + "/new");
    await connect(p, kp);
    await p.getByRole("button", { name: /get 1,000 test tokens/i }).click();
    await p.getByText("You hold 1,000 test tokens.").waitFor();
    say2("funded");
    const url = await circleUrlP;
    await sleep(joinAfterMs);
    await p.goto(url);
    await connect(p, kp);
    await p.getByRole("button", { name: /join this circle/i }).click();
    await p.getByText(/^Joined\./).first().waitFor();
    say2("joined");
    for (const round of [1, 2]) {
      if (round === skipRound) {
        say2(`skipping round ${round} on purpose`);
        continue;
      }
      const pay = p.getByRole("button", { name: new RegExp(`^Pay 100 tokens for round ${round}$`) });
      await pay.waitFor();
      await pay.click();
      await p.getByText(/^Paid\./).first().waitFor();
      say2(`paid round ${round}`);
    }
  } catch (e) {
    say2(`FAILED ${String(e).slice(0, 160)}`);
  }
}

try {
  const mates = [teammate("Asha", Keypair.generate(), 2000, 0), teammate("Bayo", Keypair.generate(), 6000, 0), teammate("Dara", dara, 10000, 2)];
  void mates;

  // ============ COLD OPEN ============
  await page.goto(APP + "/");
  const card = (html: string, ms: number) => fx("card", html).then(() => sleep(ms));
  const big = (t: string, step = 0.2, color = "#f5efe3", size = 56) =>
    `<div style="font-size:${size}px;line-height:1.25;max-width:1000px;color:${color}">${"__WORDS__"}</div>`.replace("__WORDS__", t);
  const words = (t: string, step = 0.2) => page.evaluate(([x, s]) => (window as any).__fx.words(x, s), [t, step] as const);
  await card(big(await words("Across the world, people save in circles.", 0.22)), 3000);
  await card(big(await words("Chit fund. Ajo. Tanda. Chama.", 0.5), 0, "#e9a62a", 62), 3200);
  await card(big(await words("Everyone pays in. One person takes the pot. Round after round.", 0.2)), 3400);
  await card(
    `<div style="font-size:62px;line-height:1.2;max-width:1000px;color:#ff4d5a;animation:fxGlitch .6s 1.7s 2">${await words("Until someone disappears with the money.", 0.2)}</div>`,
    3400,
  );
  await card(big(await words("What if nobody could?", 0.35), 0, "#f5efe3", 60), 2400);
  events.title = now();
  await card(
    `<svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="62" fill="none" stroke="#e9a62a" stroke-width="9" stroke-linecap="round" stroke-dasharray="400" stroke-dashoffset="400" style="animation:fxDraw 1.6s ease-out forwards"/><circle cx="75" cy="13" r="9" fill="#e9a62a" style="opacity:0;animation:fxWord .5s 1.4s forwards"/></svg>` +
      `<div style="font-size:84px;font-weight:800;letter-spacing:.01em;opacity:0;animation:fxWord .9s .9s forwards">fundsCircle</div>` +
      `<div style="font-size:28px;opacity:0;animation:fxWord .9s 1.8s forwards;color:#e9a62a">The pot lives in a program, not in a pocket.</div>`,
    4200,
  );
  await fx("cardOff");
  await sleep(900);

  // ============ ACT I ============
  await fx("chapter", "ACT I", "The circle");
  await say("fundsCircle: a savings circle on Solana. Let's start one.", 2600);
  await clickOn(page.getByRole("link", { name: /start a circle/i }).first());
  await page.waitForURL(/\/new/);
  await say("Connect a wallet (devnet).", 500);
  await connect(page, viewer, true);
  await say("New here? One click gives free test tokens and SOL for fees.", 500);
  await press(/get 1,000 test tokens/i, /You hold 1,000 test tokens\./);
  await sleep(1800);

  await say("Four members. 100 tokens each. 30-second rounds, just for the demo.", 400);
  const contribution = page.getByLabel(/Everyone pays each round/);
  await clickOn(contribution);
  await contribution.fill("");
  await contribution.pressSequentially("100", { delay: 220 });
  const members = page.getByLabel("Members");
  await moveTo(members);
  await members.selectOption("4");
  const roundLen = page.getByLabel("Round length");
  await moveTo(roundLen);
  await roundLen.selectOption("30");
  await sleep(900);
  const gb = await page.getByText("Full guarantee").first().boundingBox();
  if (gb) await fx("spot", gb.x, gb.y, gb.width, gb.height, 5200);
  await say("The deposit is everyone's guarantee. 300 covers any payment a member could miss.", 5200);
  await clickOn(page.getByRole("button", { name: "Create circle" }));
  await page.waitForURL(/\/circle\//);
  const circle = page.url().split("/circle/")[1].split(/[?#]/)[0];
  log(`circle ${circle}`);
  circleUrl(page.url());

  await say("Members lock a deposit in a vault that only the program controls.", 300);
  await connect(page, viewer, false);
  await press(/join this circle/i, /^Joined\./);
  await say("Waiting for the other three to join...", 0);
  await fast("the others join", () => page.getByRole("button", { name: /^Pay 100 tokens for round 1$/ }).waitFor());

  await say("The circle is full and running. Round 1: everyone pays 100.", 400);
  await press(/^Pay 100 tokens for round 1$/, /^Paid\./);
  await say("Waiting for the others to pay...", 0);
  await fast("everyone pays", () => page.getByRole("button", { name: /^Pay out round 1$/ }).waitFor());
  await say("Everyone paid, so anyone can pay out. No organiser needed.", 400);
  await press(/^Pay out round 1$/, /^Round paid out\./);
  await page.evaluate(() => window.scrollTo(0, 0));
  const r1 = await ringBox();
  await fx("zoom", r1.x, r1.y, 1.35, 1400);
  await say("The member whose turn it is receives the whole pot: 400.", 3600);
  await fx("unzoom");

  // ============ ACT II ============
  await fx("chapter", "ACT II", "The betrayal");
  await say("Round 2. One member has other plans.", 2200);
  await press(/^Pay 100 tokens for round 2$/, /^Paid\./);
  await say("The round deadline is ticking...", 0);
  await fast("the deadline passes", async () => {
    await page.getByRole("button", { name: /^Pay out round 2$/ }).waitFor();
    await page
      .waitForFunction(
        () => [...document.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.textContent?.trim() === "Missed").length - 1 === 1,
        undefined,
        { timeout: 90_000 },
      )
      .catch(() => log("missed-count wait timed out"));
  });
  events.betray = now();
  await page.evaluate(() => window.scrollTo(0, 0));
  await fx("flash");
  await fx("shake", 700);
  const r2 = await ringBox();
  await fx("zoom", r2.x, r2.y, 1.35, 1600);
  await say("Dara never paid.", 3400);
  await fx("unzoom");

  // ============ ACT III ============
  await fx("chapter", "ACT III", "The promise");
  const addr = dara.publicKey.toBase58();
  const daraRow = () => page.getByText(new RegExp(`^${addr.slice(0, 4)}.{1,3}${addr.slice(-4)}$`)).first();
  await say("The deadline passed, so anyone can pay out. Dara's own deposit covers her share.", 400);
  await page.mouse.wheel(0, 420);
  await sleep(600);
  await press(/^Pay out round 2$/, /^Round paid out\./);
  await fast("updating the balances", () => page.getByText("200 tokens").first().waitFor({ timeout: 45_000 }).catch(() => {}));
  events.promise = now();
  const row = await daraRow().boundingBox().catch(() => null);
  if (row) await fx("spot", 540, row.y - 4, 660, row.height + 8, 6000);
  await say("Her deposit drops from 300 to 200. The recipient still got the full 400, and nobody else lost a token.", 6200);

  await fx("card", `<div style="font-size:50px;max-width:1000px">${await words("Every circle ends the same way.", 0.25)}</div>`);
  await sleep(2200);
  await page.goto(`${APP}/circle/${FINISHED}`);
  await sleep(500);
  await fx("cardOff");
  await say("After the last round, everyone claims what's left of their deposit.", 3600);
  const r3 = await ringBox();
  await fx("zoom", r3.x, r3.y, 1.3, 1400);
  await say("Everyone ends exactly whole, even the member who missed a payment.", 4200);
  await fx("unzoom");

  // ============ FINALE ============
  await say("", 0);
  events.finale = now();
  await fx(
    "card",
    `<div style="font-size:48px;max-width:1000px">${await words("No organiser. No middleman. Nobody to trust.", 0.22)}</div>`,
  );
  await sleep(3800);
  await fx(
    "card",
    `<svg width="110" height="110" viewBox="0 0 150 150"><circle cx="75" cy="75" r="62" fill="none" stroke="#e9a62a" stroke-width="9"/><circle cx="75" cy="13" r="9" fill="#e9a62a"/></svg>` +
      `<div style="font-size:72px;font-weight:800">fundsCircle</div>` +
      `<div style="font-size:26px;color:#e9a62a">Savings circles, without the trust problem.</div>` +
      `<div style="font:500 21px system-ui;opacity:.85;margin-top:10px">6 instructions · 42 program tests · independent security review · open source (MIT)</div>` +
      `<div style="font:600 24px system-ui;margin-top:6px">github.com/Viscous106/fundscircle</div>` +
      `<div style="font:600 24px system-ui">fundscircle.vercel.app</div>` +
      `<div style="font:15px monospace;opacity:.6">Solana devnet · Program 7HYXLtECnU5YvpWzgevR3DVaq7Wbjd1gG5SbR1nf5fod</div>` +
      `<div style="font:17px system-ui;opacity:.7;margin-top:8px">Built during the Dev3pack Global Hackathon</div>`,
  );
  await sleep(8000);
  log("done");
} catch (e) {
  console.error("RECORDING FAILED:", String(e).slice(0, 600));
  console.error((await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 800));
  await page.screenshot({ path: path.join(OUT, "failure.png") }).catch(() => {});
  process.exitCode = 1;
} finally {
  const total = now();
  fs.writeFileSync(path.join(OUT, "marks.json"), JSON.stringify({ total, marks, events }, null, 1));
  await ctx.close(); // flushes the video
  await browser.close();
  log(`total ${total.toFixed(1)}s, fast ranges: ${marks.map((m) => `${m.start.toFixed(0)}-${m.end.toFixed(0)}`).join(", ")}, events ${JSON.stringify(events)}`);
  process.exit(process.exitCode ?? 0);
}
