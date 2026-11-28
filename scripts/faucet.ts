// Mints test tokens to any wallet (creating its token account if needed).
//   RPC_URL=... pnpm tsx faucet.ts <wallet> [amount-in-tokens=1000]
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { TOKEN, getEnv, mintAuthorityFor, readDeployments } from "./lib.js";

const [recipientArg, amountArg] = process.argv.slice(2);
if (!recipientArg) {
  console.error("usage: faucet.ts <wallet> [amount-in-tokens=1000]");
  process.exit(1);
}
const amount = Number(amountArg ?? 1000);

const { connection, payer } = getEnv();
const mint = new PublicKey(readDeployments().mint!);
const owner = new PublicKey(recipientArg);

const ata = await getOrCreateAssociatedTokenAccount(connection, payer, mint, owner);
const authority = await mintAuthorityFor(connection, mint, payer);
const sig = await mintTo(connection, payer, mint, ata.address, authority, BigInt(amount) * BigInt(TOKEN));
console.log(`Minted ${amount} tokens to ${owner.toBase58()} (token account ${ata.address.toBase58()}) — ${sig}`);
