import { PublicKey } from "@solana/web3.js";

// Seeds mirror programs/funds_circle/src/constants.rs: b"circle", b"vault", b"member".
const enc = new TextEncoder();

function u64le(n: bigint): Uint8Array {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setBigUint64(0, n, true);
  return bytes;
}

export const circlePda = (programId: PublicKey, creator: PublicKey, circleId: bigint) =>
  PublicKey.findProgramAddressSync([enc.encode("circle"), creator.toBytes(), u64le(circleId)], programId)[0];

export const vaultPda = (programId: PublicKey, circle: PublicKey) =>
  PublicKey.findProgramAddressSync([enc.encode("vault"), circle.toBytes()], programId)[0];

export const memberPda = (programId: PublicKey, circle: PublicKey, wallet: PublicKey) =>
  PublicKey.findProgramAddressSync([enc.encode("member"), circle.toBytes(), wallet.toBytes()], programId)[0];
