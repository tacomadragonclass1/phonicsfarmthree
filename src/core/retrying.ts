/** Milliseconds before each new try at a download. School and home wifi drop one now and then. */
export const RETRY_WAITS: readonly number[] = [500, 1500, 4000];

/** Runs `task` again after each wait until it works; the last failure is the one reported. */
export async function retrying<T>(task: () => Promise<T>, waits: readonly number[] = RETRY_WAITS): Promise<T> {
  for (const wait of waits) {
    try {
      return await task();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  return task();
}
