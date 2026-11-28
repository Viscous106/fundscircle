import { describe, expect, it } from "vitest";
import { retryStaleBlockhash } from "@/lib/retry";

const noWait = async () => {};

describe("retryStaleBlockhash: the public RPC can simulate on a node that has not seen the blockhash yet", () => {
  it("returns the result when the first try works", async () => {
    let calls = 0;
    const result = await retryStaleBlockhash(async () => ++calls, { sleep: noWait });
    expect(result).toBe(1);
  });

  it("retries a 'Blockhash not found' failure and then succeeds", async () => {
    let calls = 0;
    const result = await retryStaleBlockhash(
      async () => {
        if (++calls < 3) throw new Error("Simulation failed. Message: Transaction simulation failed: Blockhash not found.");
        return "signature";
      },
      { sleep: noWait },
    );
    expect(result).toBe("signature");
    expect(calls).toBe(3);
  });

  it("gives up after the attempts run out and rethrows the original error", async () => {
    let calls = 0;
    await expect(
      retryStaleBlockhash(
        async () => {
          calls++;
          throw new Error("Blockhash not found");
        },
        { attempts: 3, sleep: noWait },
      ),
    ).rejects.toThrow("Blockhash not found");
    expect(calls).toBe(3);
  });

  it("never retries anything else (a program error or a wallet rejection must surface at once)", async () => {
    let calls = 0;
    await expect(
      retryStaleBlockhash(
        async () => {
          calls++;
          throw new Error("User rejected the request.");
        },
        { sleep: noWait },
      ),
    ).rejects.toThrow("User rejected");
    expect(calls).toBe(1);
  });
});
