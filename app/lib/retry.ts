/**
 * The free public devnet RPC is load-balanced: a transaction can be simulated on a node that has not seen its
 * blockhash yet and fail with "Blockhash not found". That failure happens before anything is sent, so trying again
 * (with a fresh blockhash) is always safe. Nothing else is ever retried.
 */
export async function retryStaleBlockhash<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; delayMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  const { attempts = 4, delayMs = 1_500, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) } = opts;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const stale = /blockhash not found/i.test(String((e as Error)?.message ?? e));
      if (!stale || attempt >= attempts) throw e;
      await sleep(delayMs);
    }
  }
}
