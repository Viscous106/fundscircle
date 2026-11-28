import { describe, expect, it } from "vitest";
import { explainError } from "@/lib/errors";

const anchorError = (code: string) => ({ error: { errorCode: { code, number: 6000 } }, message: `AnchorError: ${code}` });

describe("explainError turns raw failures into plain sentences", () => {
  it("a wallet rejection is not an error worth alarming about", () => {
    const e = Object.assign(new Error("User rejected the request."), { name: "WalletSignTransactionError" });
    expect(explainError(e)).toBe("You cancelled the request in your wallet.");
  });

  it("wallet connection rejection too", () => {
    expect(explainError(new Error("User rejected the request. [object Object]"))).toBe(
      "You cancelled the request in your wallet.",
    );
  });

  it.each([
    ["RoundNotOver", "This round isn't over yet. It ends when everyone has paid or the deadline passes."],
    ["AlreadyPaid", "You've already paid this round."],
    ["CircleNotOpen", "This circle is no longer open to new members."],
    ["CircleFull", "This circle is full."],
    ["NotActive", "This circle isn't running yet."],
    ["NotCompleted", "The circle hasn't finished yet."],
    ["NothingToClaim", "There's no deposit left to claim."],
    ["InvalidMembers", "The member list was out of date. Refresh the page and try again."],
    ["WrongRecipient", "That token account doesn't belong to the member who receives the pot."],
    ["WrongMint", "That token account holds a different token than this circle uses."],
  ])("program error %s", (code, sentence) => {
    expect(explainError(anchorError(code))).toBe(sentence);
  });

  it("finds a program error code inside a plain log message", () => {
    const e = new Error("failed: AnchorError thrown in claim_deposit.rs:39. Error Code: NothingToClaim. Error Number: 6009.");
    expect(explainError(e)).toBe("There's no deposit left to claim.");
  });

  it("a missing token account means the wallet has no test tokens yet", () => {
    const e = new Error(
      "AnchorError caused by account: member_token. Error Code: AccountNotInitialized. Error Number: 3012.",
    );
    expect(explainError(e)).toBe("Your wallet has no test tokens yet. Get test tokens first.");
  });

  it("not enough tokens", () => {
    expect(explainError(new Error("Program log: Error: insufficient funds\nfailed: custom program error: 0x1"))).toBe(
      "Your wallet doesn't have enough test tokens.",
    );
  });

  it("no SOL for fees", () => {
    expect(explainError(new Error("Attempt to debit an account but found no record of a prior credit."))).toBe(
      "Your wallet has no devnet SOL to pay the network fee. Get some from a devnet faucet.",
    );
  });

  it("a busy RPC", () => {
    expect(explainError(new Error("429 Too Many Requests: Too many requests for a specific RPC call"))).toBe(
      "The network endpoint is busy. Wait a few seconds and try again.",
    );
  });

  it("an expired transaction", () => {
    expect(explainError(new Error("TransactionExpiredBlockheightExceededError: block height exceeded"))).toBe(
      "The transaction took too long and expired. Try again.",
    );
  });

  it("unknown failures keep a short, honest message", () => {
    expect(explainError(new Error("something weird"))).toBe("Something went wrong: something weird");
  });

  it("copes with non-Error values", () => {
    expect(explainError("boom")).toBe("Something went wrong: boom");
    expect(explainError(undefined)).toBe("Something went wrong.");
  });
});
