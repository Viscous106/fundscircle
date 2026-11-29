import { PublicKey } from "@solana/web3.js";
import { MINT } from "@/lib/config";
import { explainError } from "@/lib/errors";
import { createLimiter, parseWallet, requestSol, requestTokens } from "@/lib/faucet";
import { loadFaucetKeypair } from "@/lib/faucet-server";
import { createConnection } from "@/lib/rpc";

// A brake, not a guarantee: in-memory, so each serverless instance counts separately.
const limiter = createLimiter({ max: 10, windowMs: 60 * 60 * 1000 });

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!limiter.hit(ip, Date.now())) {
    return Response.json({ error: "Too many requests from this network. Try again in an hour." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const wallet = parseWallet(body?.wallet);
  if (!wallet) return Response.json({ error: "Send a valid wallet address." }, { status: 400 });

  const faucet = loadFaucetKeypair();
  if (!faucet) return Response.json({ error: "The test-token faucet isn't set up on this server." }, { status: 503 });

  try {
    const connection = createConnection();
    const result = await requestTokens(connection, faucet, new PublicKey(MINT), wallet);
    const sol = await requestSol(connection, faucet, wallet);
    return Response.json({
      minted: result.minted,
      balance: result.balance.toString(),
      signature: result.signature ?? null,
      sol,
    });
  } catch (e) {
    return Response.json({ error: explainError(e) }, { status: 502 });
  }
}
