import { invoke } from '@tauri-apps/api/core';

let clearTimerId = null;

function isTauri() {
  return Boolean(typeof window !== 'undefined' && window.__TAURI_INTERNALS__);
}

/**
 * Copy sensitive text to the clipboard and automatically clear it after `clearAfterMs`.
 * Uses native Rust `arboard` in Tauri so clearing works even when the window is unfocused.
 */
export async function secureCopy(text, clearAfterMs = 20000) {
  if (!text) return;

  if (isTauri()) {
    await invoke('clipboard_copy_secret', {
      secret: text,
      clearAfterSecs: Math.max(5, Math.round(clearAfterMs / 1000)),
    });
    return;
  }

  if (clearTimerId) {
    clearTimeout(clearTimerId);
    clearTimerId = null;
  }

  await navigator.clipboard.writeText(text);
  clearTimerId = setTimeout(async () => {
    try {
      await navigator.clipboard.writeText('');
    } catch {
      // Best-effort clear in browser mode
    } finally {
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

  if (isTauri()) {
    try {
      await invoke('clipboard_clear');
    } catch {
      // Ignore if unavailable
    }
    return;
  }

  try {
    await navigator.clipboard.writeText('');
  } catch {
    // Ignore if clipboard is unavailable
  }
}
