// Runtime configuration. Defaults point at the devnet deployment recorded in ../deployments.json;
// override per environment with NEXT_PUBLIC_* variables (e.g. a keyed RPC URL on Vercel).
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
export const PROGRAM_ID = process.env.NEXT_PUBLIC_PROGRAM_ID ?? "7HYXLtECnU5YvpWzgevR3DVaq7Wbjd1gG5SbR1nf5fod";
export const MINT = process.env.NEXT_PUBLIC_MINT ?? "5jKhNG3Hwc5jQE8u8G8q94DnKJgw5f1tvbFeLVu8Sb1e";
/** Hide circles created before this time (unix ms) from the home list. 0 shows every circle on the program. */
export const LIST_SINCE_MS = Number(process.env.NEXT_PUBLIC_LIST_SINCE_MS ?? 0);
export const CLUSTER = "devnet" as const;
export const DECIMALS = 6;

export const explorerTx = (signature: string) => `https://explorer.solana.com/tx/${signature}?cluster=${CLUSTER}`;

export const explorerAddress = (address: string) => `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;
