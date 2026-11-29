// Builds and sends the program's instructions for the connected wallet. Each function returns the signature.
// Program errors come back as Anchor errors; show them to people with explainError().
import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { type Connection, PublicKey, SystemProgram } from "@solana/web3.js";
import idl from "@/lib/idl/funds_circle.json";
import type { NewCircleValue } from "@/lib/actions";
import type { CircleView, MemberView } from "@/lib/circle";
import { withPollingConfirmation } from "@/lib/confirm";
import { PROGRAM_ID } from "@/lib/config";
import { circlePda, memberPda, vaultPda } from "@/lib/pdas";
import { retryStaleBlockhash } from "@/lib/retry";

/** Anything that can sign: a wallet-adapter AnchorWallet in the browser, an Anchor `Wallet` in tests. */
export type TxWallet = ConstructorParameters<typeof AnchorProvider>[1];

const programId = () => new PublicKey(PROGRAM_ID);

function programFor(connection: Connection, wallet: TxWallet): Program {
  return new Program(idl as never, new AnchorProvider(withPollingConfirmation(connection), wallet, { commitment: "confirmed" }));
}

/** Each wallet uses its associated token account for the circle's token. */
export const tokenAccountOf = (mint: string, owner: PublicKey | string) =>
  getAssociatedTokenAddressSync(new PublicKey(mint), new PublicKey(owner));

const asKey = (address: string) => new PublicKey(address);

export async function createCircle(
  connection: Connection,
  wallet: TxWallet,
  value: NewCircleValue,
  mint: string,
  circleId: bigint = BigInt(Date.now()),
): Promise<{ signature: string; circle: string }> {
  const creator = wallet.publicKey;
  const circle = circlePda(programId(), creator, circleId);
  const signature = await retryStaleBlockhash(() => programFor(connection, wallet)
    .methods.createCircle(
      new BN(circleId.toString()),
      new BN(value.contribution.toString()),
      new BN(value.deposit.toString()),
      value.maxMembers,
      new BN(value.roundSecs),
    )
    .accounts({
      creator,
      mint: asKey(mint),
      circle,
      vault: vaultPda(programId(), circle),
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc());
  return { signature, circle: circle.toBase58() };
}

const memberAccounts = (wallet: TxWallet, circle: CircleView) => {
  const circleKey = asKey(circle.address);
  return {
    wallet: wallet.publicKey,
    circle: circleKey,
    member: memberPda(programId(), circleKey, wallet.publicKey),
    vault: vaultPda(programId(), circleKey),
    memberToken: tokenAccountOf(circle.mint, wallet.publicKey),
    tokenProgram: TOKEN_PROGRAM_ID,
  };
};

export const joinCircle = (connection: Connection, wallet: TxWallet, circle: CircleView) =>
  retryStaleBlockhash(() =>
    programFor(connection, wallet)
      .methods.joinCircle()
      .accounts({ ...memberAccounts(wallet, circle), systemProgram: SystemProgram.programId })
      .rpc(),
  );

export const contribute = (connection: Connection, wallet: TxWallet, circle: CircleView) =>
  retryStaleBlockhash(() => programFor(connection, wallet).methods.contribute().accounts(memberAccounts(wallet, circle)).rpc());

export const claimDeposit = (connection: Connection, wallet: TxWallet, circle: CircleView) =>
  retryStaleBlockhash(() => programFor(connection, wallet).methods.claimDeposit().accounts(memberAccounts(wallet, circle)).rpc());

/** Leaving from a seat that is not the newest also needs the newest member's account, so they can take the seat. */
export function leaveCircle(connection: Connection, wallet: TxWallet, circle: CircleView, members: MemberView[]) {
  const me = members.find((m) => m.wallet === wallet.publicKey.toBase58());
  const newest = members.find((m) => m.index === circle.memberCount - 1);
  const extra =
    me && newest && me.index !== newest.index
      ? [{ pubkey: asKey(newest.address), isWritable: true, isSigner: false }]
      : [];
  return retryStaleBlockhash(() =>
    programFor(connection, wallet)
      .methods.leaveCircle()
      .accounts(memberAccounts(wallet, circle))
      .remainingAccounts(extra)
      .rpc(),
  );
}

/** Anyone may pay a due round out; it needs every member's account and the recipient's token account. */
export function payout(connection: Connection, wallet: TxWallet, circle: CircleView, members: MemberView[]) {
  const recipient = members.find((m) => m.index === circle.currentRound);
  if (!recipient) return Promise.reject(new Error("Error Code: InvalidMembers"));
  const circleKey = asKey(circle.address);
  return retryStaleBlockhash(() => programFor(connection, wallet)
    .methods.payout()
    .accounts({
      payer: wallet.publicKey,
      circle: circleKey,
      vault: vaultPda(programId(), circleKey),
      recipientToken: tokenAccountOf(circle.mint, recipient.wallet),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .remainingAccounts(members.map((m) => ({ pubkey: asKey(m.address), isWritable: true, isSigner: false })))
    .rpc());
}
