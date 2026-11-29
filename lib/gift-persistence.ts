/** A short link is usable only once at least one remote gift store acknowledges it. */
export async function confirmGiftSaved(writes: Promise<unknown>[], timeoutMs = 10000): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.any(writes),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Gift save timed out")), timeoutMs);
      }),
    ]);
  } catch {
    throw new Error("We couldn’t save your gift yet. Check your connection and try wrapping it again. Your note is still here.");
  } finally {
    clearTimeout(timer);
  }
}
