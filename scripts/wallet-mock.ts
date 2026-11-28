import type { Keypair } from "@solana/web3.js";

// A Wallet Standard wallet backed by a throwaway key, for headless browser tests and screenshots.
const ICON =
  "data:image/svg+xml;base64," +
  Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#e9a62a"/></svg>').toString("base64");
/** A Wallet Standard wallet that signs with a given ed25519 seed, injected before the app loads. */
export function walletScript(kp: Keypair): string {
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
      version: "1.0.0", name: "Test Wallet", icon: ${JSON.stringify(ICON)}, chains, accounts: [account],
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

