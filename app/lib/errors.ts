// Plain-language explanations for the things that go wrong when signing and sending a transaction.

const PROGRAM_ERRORS: Record<string, string> = {
  InvalidParams: "Those circle settings aren't valid.",
  CircleNotOpen: "This circle is no longer open to new members.",
  CircleFull: "This circle is full.",
  NotActive: "This circle isn't running yet.",
  AlreadyPaid: "You've already paid this round.",
  RoundNotOver: "This round isn't over yet. It ends when everyone has paid or the deadline passes.",
  WrongRecipient: "That token account doesn't belong to the member who receives the pot.",
  WrongMint: "That token account holds a different token than this circle uses.",
  NotCompleted: "The circle hasn't finished yet.",
  NothingToClaim: "There's no deposit left to claim.",
  MathOverflow: "Those amounts are too large.",
  Unauthorized: "You can't do that in this circle.",
  InvalidMembers: "The member list was out of date. Refresh the page and try again.",
};

type AnchorLike = { error?: { errorCode?: { code?: string } } };

function messageOf(e: unknown): string | undefined {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
    return (e as { message: string }).message;
  }
  return undefined;
}

export function explainError(e: unknown): string {
  const message = messageOf(e);
  const text = message ?? "";

  if (/user rejected|rejected the request|user denied|request was rejected/i.test(text)) {
    return "You cancelled the request in your wallet.";
  }

  const code = (e as AnchorLike | undefined)?.error?.errorCode?.code ?? /Error Code: (\w+)/.exec(text)?.[1];
  if (code === "AccountNotInitialized" && /member_token/.test(text)) {
    return "Your wallet has no test tokens yet. Get test tokens first.";
  }
  if (code && PROGRAM_ERRORS[code]) return PROGRAM_ERRORS[code];

  if (/no record of a prior credit|insufficient lamports|insufficient funds for fee/i.test(text)) {
    return "Your wallet has no devnet SOL to pay the network fee. Get some from a devnet faucet.";
  }
  if (/insufficient funds|custom program error: 0x1\b/i.test(text)) {
    return "Your wallet doesn't have enough test tokens.";
  }
  if (/429|too many requests/i.test(text)) {
    return "The network endpoint is busy. Wait a few seconds and try again.";
  }
  if (/block height exceeded|transaction.*expired|expired/i.test(text)) {
    return "The transaction took too long and expired. Try again.";
  }
  return message ? `Something went wrong: ${message}` : "Something went wrong.";
}
