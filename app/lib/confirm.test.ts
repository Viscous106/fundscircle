import { describe, expect, it, vi } from "vitest";
import type { Connection } from "@solana/web3.js";
import { pollConfirmation, withPollingConfirmation } from "@/lib/confirm";

type Status = { err: unknown; confirmationStatus?: string } | null;
const reader = (...answers: Array<Status | Error>) => {
  let i = 0;
  return {
    getSignatureStatuses: vi.fn(async () => {
      const next = answers[Math.min(i++, answers.length - 1)];
      if (next instanceof Error) throw next;
      return { context: { slot: 1 }, value: [next] };
    }),
  };
};
const fast = { intervalMs: 0, timeoutMs: 500 };

describe("pollConfirmation: confirm by asking, not by listening on a websocket", () => {
  it("returns once the transaction is confirmed, after a few empty answers", async () => {
    const r = reader(null, null, { err: null, confirmationStatus: "confirmed" });
    const result = await pollConfirmation(r as never, "sig", "confirmed", fast);
    expect(result.value.err).toBeNull();
    expect(r.getSignatureStatuses).toHaveBeenCalledTimes(3);
  });
  it("reports a failed transaction instead of waiting for it", async () => {
    const result = await pollConfirmation(reader({ err: { InstructionError: [0, { Custom: 6007 }] } }) as never, "sig", "confirmed", fast);
    expect(result.value.err).toEqual({ InstructionError: [0, { Custom: 6007 }] });
  });
  it("keeps waiting while the transaction is only processed", async () => {
    const r = reader({ err: null, confirmationStatus: "processed" }, { err: null, confirmationStatus: "confirmed" });
    await pollConfirmation(r as never, "sig", "confirmed", fast);
    expect(r.getSignatureStatuses).toHaveBeenCalledTimes(2);
  });
  it("accepts a finalized transaction when confirmed was asked for", async () => {
    const result = await pollConfirmation(reader({ err: null, confirmationStatus: "finalized" }) as never, "sig", "confirmed", fast);
    expect(result.value.err).toBeNull();
  });
  it("a finalized request is not satisfied by confirmed", async () => {
    const r = reader({ err: null, confirmationStatus: "confirmed" }, { err: null, confirmationStatus: "finalized" });
    await pollConfirmation(r as never, "sig", "finalized", fast);
    expect(r.getSignatureStatuses).toHaveBeenCalledTimes(2);
  });
  it("survives a rate-limited read and tries again", async () => {
    const r = reader(new Error("429 Too Many Requests"), { err: null, confirmationStatus: "confirmed" });
    const result = await pollConfirmation(r as never, "sig", "confirmed", fast);
    expect(result.value.err).toBeNull();
  });
  it("gives up with a TimeoutError (the name Anchor retries on)", async () => {
    await expect(pollConfirmation(reader(null) as never, "sig", "confirmed", { intervalMs: 5, timeoutMs: 30 })).rejects.toMatchObject({
      name: "TimeoutError",
    });
  });
});

describe("withPollingConfirmation", () => {
  const base = {
    getSignatureStatuses: vi.fn(async () => ({ context: { slot: 1 }, value: [{ err: null, confirmationStatus: "confirmed" }] })),
    getBalance: vi.fn(async () => 42),
    confirmTransaction: vi.fn(async () => {
      throw new Error("the websocket path must not be used");
    }),
  };
  const wrapped = withPollingConfirmation(base as unknown as Connection);

  it("answers confirmTransaction(signature) by polling", async () => {
    expect((await wrapped.confirmTransaction("sig", "confirmed")).value.err).toBeNull();
    expect(base.confirmTransaction).not.toHaveBeenCalled();
  });
  it("answers the blockhash-strategy form by polling too", async () => {
    const strategy = { signature: "sig", blockhash: "b", lastValidBlockHeight: 1 };
    expect((await wrapped.confirmTransaction(strategy, "confirmed")).value.err).toBeNull();
  });
  it("passes every other call through unchanged", async () => {
    expect(await wrapped.getBalance({} as never)).toBe(42);
  });
});
