let clearTimerId = null;
let lastCopiedSecret = null;

/**
 * Copy sensitive text to the clipboard and automatically clear it after `clearAfterMs`.
 */
export async function secureCopy(text, clearAfterMs = 20000) {
  if (!text) return;

  if (clearTimerId) {
    clearTimeout(clearTimerId);
    clearTimerId = null;
  }

  await navigator.clipboard.writeText(text);
  lastCopiedSecret = text;

  clearTimerId = setTimeout(async () => {
    try {
      if (navigator.clipboard.readText) {
        const current = await navigator.clipboard.readText();
        if (current === lastCopiedSecret) {
          await navigator.clipboard.writeText('');
        }
      } else {
        await navigator.clipboard.writeText('');
      }
    } catch {
      // Clipboard read/write may fail if window is unfocused; best-effort clear
    } finally {
      lastCopiedSecret = null;
      clearTimerId = null;
    }
  }, clearAfterMs);
}

/**
 * Immediately clear any pending clipboard secret (e.g. on vault lock).
 */
export async function clearPendingClipboard() {
  if (clearTimerId) {
    clearTimeout(clearTimerId);
    clearTimerId = null;
  }
  if (lastCopiedSecret !== null) {
    try {
      await navigator.clipboard.writeText('');
    } catch {
      // Ignore if clipboard is unavailable
    }
    lastCopiedSecret = null;
  }
}
