// Cinematic overlay effects for the recorded demo. Injected into the page before it loads (record-demo.ts).
(() => {
  const AMBER = "#e9a62a";
  const style = document.createElement("style");
  style.textContent = `
    @keyframes fxWord { from { opacity:0; transform:translateY(14px); filter:blur(6px);} to { opacity:1; transform:none; filter:none;} }
    @keyframes fxGlitch { 0%,100%{transform:translate(0)} 10%{transform:translate(-6px,2px)} 20%{transform:translate(5px,-3px)} 30%{transform:translate(-3px,4px)} 40%{transform:translate(4px,0)} 50%{transform:translate(0)} }
    @keyframes fxDraw { from { stroke-dashoffset: 400; } to { stroke-dashoffset: 0; } }
    @keyframes fxPulse { 0%,100% { box-shadow:0 0 0 0 rgba(233,166,42,.75), 0 0 30px 6px rgba(233,166,42,.5);} 50% { box-shadow:0 0 0 14px rgba(233,166,42,0), 0 0 44px 12px rgba(233,166,42,.7);} }
    @keyframes fxRipple { from { transform:translate(-50%,-50%) scale(.3); opacity:.9;} to { transform:translate(-50%,-50%) scale(2.6); opacity:0;} }
    @keyframes fxChapter { 0% { opacity:0; transform:translateX(-30px);} 12%,85% { opacity:1; transform:none;} 100% { opacity:0; transform:translateX(20px);} }
    @keyframes fxFlash { 0% { opacity:0;} 15% { opacity:1;} 100% { opacity:0;} }
    .fx-word { display:inline-block; opacity:0; animation: fxWord .7s ease-out forwards; margin:0 .18em; }
  `;
  const ensureStyle = () => { if (!style.isConnected && document.documentElement) document.documentElement.appendChild(style); };
  ensureStyle();
  document.addEventListener("DOMContentLoaded", ensureStyle);

  const mk = (id, css) => {
    ensureStyle();
    let el = document.getElementById(id);
    if (!el) { el = document.createElement("div"); el.id = id; document.documentElement.appendChild(el); }
    el.style.cssText = css;
    return el;
  };
  const Z = 2147483000;
  const words = (text, step = 0.18, delay = 0) =>
    text.split(" ").map((w, i) => `<span class="fx-word" style="animation-delay:${(delay + i * step).toFixed(2)}s">${w}</span>`).join("");

  window.__fx = {
    words,
    /** Full-screen card (opaque by default). */
    card(html, { bg = "#0a0908", color = "#f5efe3" } = {}) {
      const el = mk("__card", `position:fixed;inset:0;z-index:${Z + 5};background:${bg};color:${color};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;font-family:'Georgia','Times New Roman',serif;padding:60px;transition:opacity .5s;opacity:1`);
      el.innerHTML = html;
    },
    cardOff() {
      const el = document.getElementById("__card");
      if (!el) return;
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 600);
    },
    chapter(num, title) {
      const el = mk("__chap", `position:fixed;left:48px;top:46px;z-index:${Z + 3};font-family:Georgia,serif;color:#fff;background:linear-gradient(90deg,rgba(10,9,8,.92),rgba(10,9,8,.55));padding:14px 26px 14px 22px;border-left:5px solid ${AMBER};animation:fxChapter 4.2s ease both;pointer-events:none`);
      el.innerHTML = `<div style="font:600 15px system-ui;letter-spacing:.35em;color:${AMBER}">${num}</div><div style="font-size:34px;font-weight:700;margin-top:2px">${title}</div>`;
      setTimeout(() => el.remove(), 4400);
    },
    badge(text) {
      if (!text) return document.getElementById("__badge")?.remove();
      const el = mk("__badge", `position:fixed;right:28px;top:26px;z-index:${Z + 3};background:rgba(10,9,8,.88);color:${AMBER};font:700 20px system-ui;padding:10px 18px;border-radius:999px;border:2px solid ${AMBER};pointer-events:none`);
      el.textContent = text;
    },
    flash(color = "rgba(190,30,45,.55)") {
      const el = mk("__flash", `position:fixed;inset:0;z-index:${Z + 2};pointer-events:none;background:radial-gradient(ellipse at center, transparent 35%, ${color} 100%);animation:fxFlash 1.6s ease-out both`);
      setTimeout(() => el.remove(), 1700);
    },
    shake(ms = 600) {
      document.body.style.animation = `fxGlitch ${ms}ms linear`;
      setTimeout(() => (document.body.style.animation = ""), ms + 50);
    },
    zoom(x, y, scale = 1.3, ms = 1400) {
      const b = document.body;
      b.style.transition = `transform ${ms}ms cubic-bezier(.2,.7,.2,1)`;
      b.style.transformOrigin = `${x}px ${y + window.scrollY}px`;
      b.style.transform = `scale(${scale})`;
    },
    unzoom(ms = 1000) {
      const b = document.body;
      b.style.transition = `transform ${ms}ms ease`;
      b.style.transform = "none";
    },
    spot(x, y, w, h, ms = 4000) {
      const el = mk("__spot", `position:fixed;left:${x - 8}px;top:${y - 6}px;width:${w + 16}px;height:${h + 12}px;z-index:${Z + 1};border:3px solid ${AMBER};border-radius:12px;pointer-events:none;animation:fxPulse 1.1s ease-in-out infinite`);
      if (ms) setTimeout(() => el.remove(), ms);
    },
    spotOff() { document.getElementById("__spot")?.remove(); },
    cursor(x, y, ms = 700) {
      const el = mk("__cur", `position:fixed;left:0;top:0;width:26px;height:26px;margin:-4px 0 0 -4px;z-index:${Z + 4};pointer-events:none;transition:transform ${ms}ms cubic-bezier(.3,.7,.2,1);transform:translate(${x}px,${y}px)`);
      if (!el.innerHTML) el.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l17 8-7.5 2.2L9.5 20z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
      requestAnimationFrame(() => (el.style.transform = `translate(${x}px,${y}px)`));
    },
    ripple(x, y) {
      const r = document.createElement("div");
      r.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:46px;height:46px;border-radius:50%;border:3px solid ${AMBER};z-index:${Z + 4};pointer-events:none;animation:fxRipple .7s ease-out forwards`;
      document.documentElement.appendChild(r);
      setTimeout(() => r.remove(), 800);
    },
  };
})();
