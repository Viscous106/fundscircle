import { AnchorProvider, Program } from "@anchor-lang/core";
import { type Connection, PublicKey } from "@solana/web3.js";
import idl from "@/lib/idl/funds_circle.json";
import {
  parseCircle,
  parseMember,
  type CircleView,
  type MemberView,
  type RawCircle,
  type RawMember,
} from "@/lib/circle";
import { PROGRAM_ID } from "@/lib/config";
import { vaultPda } from "@/lib/pdas";

type Fetched<T> = { publicKey: PublicKey; account: T };
type AccountNamespace = {
  circle: { fetchNullable(address: PublicKey): Promise<RawCircle | null>; all(): Promise<Fetched<RawCircle>[]> };
  member: { all(filters: { memcmp: { offset: number; bytes: string } }[]): Promise<Fetched<RawMember>[]> };
};

/** A Program bound to a throwaway wallet: enough to decode accounts, never signs anything. */
export function readonlyProgram(connection: Connection): Program {
  const wallet = {
    publicKey: PublicKey.default,
    signTransaction: async <T>(tx: T) => tx,
    signAllTransactions: async <T>(txs: T[]) => txs,
  };
  return new Program(idl as never, new AnchorProvider(connection, wallet as never, { commitment: "confirmed" }));
}

const accounts = (connection: Connection) => readonlyProgram(connection).account as unknown as AccountNamespace;

const newestFirst = (a: CircleView, b: CircleView) => (a.circleId < b.circleId ? 1 : a.circleId > b.circleId ? -1 : 0);

export async function fetchCircles(connection: Connection): Promise<CircleView[]> {
  const all = await accounts(connection).circle.all();
  return all.map((a) => parseCircle(a.publicKey.toBase58(), a.account)).sort(newestFirst);
}

export async function fetchCircle(connection: Connection, address: string): Promise<CircleView | null> {
  let key: PublicKey;
  try {
    key = new PublicKey(address);
  } catch {
    return null; // not even a valid address
  }
  const raw = await accounts(connection)
    .circle.fetchNullable(key)
    .catch(() => null); // exists but is not a Circle account
  return raw ? parseCircle(key.toBase58(), raw) : null;
}

/** Members of one circle, in slot order. `circle` is the first field of Member, right after the 8-byte discriminator. */
export async function fetchMembers(connection: Connection, circleAddress: string): Promise<MemberView[]> {
  const all = await accounts(connection).member.all([{ memcmp: { offset: 8, bytes: circleAddress } }]);
  return all.map((a) => parseMember(a.publicKey.toBase58(), a.account)).sort((a, b) => a.index - b.index);
}

export async function fetchVaultBalance(connection: Connection, circleAddress: string): Promise<bigint> {
  const vault = vaultPda(new PublicKey(PROGRAM_ID), new PublicKey(circleAddress));
  const { value } = await connection.getTokenAccountBalance(vault);
  return BigInt(value.amount);
}
