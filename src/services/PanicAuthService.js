import { invoke } from '@tauri-apps/api/core';

/**
 * Returns true when running inside the Tauri desktop runtime.
 */
export function isDesktopBackendAvailable() {
  return Boolean(typeof window !== 'undefined' && window.__TAURI_INTERNALS__);
}

/**
 * Fetch whether Panic Mode is configured for a user without exposing any hash or salt.
 */
export async function getPanicStatus(userId = 'default') {
  if (!isDesktopBackendAvailable()) {
    return { supported: false, configured: false, updatedAt: null };
  }
  const res = await invoke('panic_get_status', { userId });
  return {
    supported: true,
    configured: Boolean(res?.configured),
    updatedAt: res?.updated_at ?? null,
  };
}

export async function beginAuthSession(userId = 'default') {
  if (!isDesktopBackendAvailable()) {
    return null;
  }
  return await invoke('auth_begin_session', { userId });
}

export async function endAuthSession() {
  if (!isDesktopBackendAvailable()) {
    return;
  }
  await invoke('auth_end_session');
}

/**
 * Set or update the Panic Mode password in the encrypted Tauri backend store.
 */
export async function setPanicPassword(userId = 'default', panicPassword, sessionToken) {
  if (!isDesktopBackendAvailable()) {
    throw new Error('Encrypted Panic Mode requires the Tauri desktop application.');
  }
  await invoke('panic_set_password', { userId, panicPassword, sessionToken: sessionToken || '' });
}

/**
 * Verify a candidate password against the encrypted Panic Mode hash in Rust.
 */
export async function verifyPanicPassword(userId = 'default', candidate) {
  if (!isDesktopBackendAvailable()) {
    return false;
  }
  return Boolean(await invoke('panic_verify_password', { userId, candidate }));
}

/**
 * Disable Panic Mode for a user in the encrypted Tauri backend store.
 */
export async function disablePanicPassword(userId = 'default', sessionToken) {
  if (!isDesktopBackendAvailable()) {
    throw new Error('Encrypted Panic Mode requires the Tauri desktop application.');
  }
  await invoke('panic_disable', { userId, sessionToken: sessionToken || '' });
}

/**
 * Clean up a deleted or reset user's Panic Mode record from the Tauri backend store.
 */
export async function deletePanicUser(userId = 'default') {
  if (!isDesktopBackendAvailable()) {
    return;
  }
  await invoke('panic_delete_user', { userId });
}

export async function getCooldownStatus(userId = 'default') {
  if (!isDesktopBackendAvailable()) {
    return { failedAttempts: 0, remainingSeconds: 0 };
  }
  const res = await invoke('cooldown_get_status', { userId });
  return {
    failedAttempts: Number(res?.failed_attempts ?? 0),
    remainingSeconds: Number(res?.remaining_seconds ?? 0),
  };
}

export async function recordCooldownFailure(userId = 'default') {
  if (!isDesktopBackendAvailable()) {
    return null;
  }
  const res = await invoke('cooldown_record_failure', { userId });
  return {
    failedAttempts: Number(res?.failed_attempts ?? 0),
    remainingSeconds: Number(res?.remaining_seconds ?? 0),
  };
}

export async function resetCooldown(userId = 'default') {
  if (!isDesktopBackendAvailable()) {
    return;
  }
  await invoke('cooldown_reset', { userId });
}

export async function cancelActiveShares() {
  if (!isDesktopBackendAvailable()) {
    return;
  }
  await invoke('cancel_share');
}

/**
 * Default believable decoy vault items for Plausible Deniability.
 */
export function createDefaultFakeItems() {
  const now = Date.now();
  return [
    { id: now + 1, title: 'Netflix', username: 'ali.movies@gmail.com', password: 'NetflixPassword2024!', category: 'Personal', protectionLevel: 'normal', strength: 'strong' },
    { id: now + 2, title: 'Gmail', username: 'mohammed.work99@gmail.com', password: 'P@ssw0rd!99', category: 'Work', protectionLevel: 'maximum', strength: 'strong' },
    { id: now + 3, title: 'Facebook', username: 'omar_social@yahoo.com', password: 'fb_omar_1990', category: 'Social', protectionLevel: 'normal', strength: 'medium' },
    { id: now + 4, title: 'Paypal', username: 'khaled.finance@gmail.com', password: 'Paypal#Secure$99', category: 'Finance', protectionLevel: 'maximum', strength: 'strong' },
    { id: now + 5, title: 'Instagram', username: 'ali_insta', password: 'Insta_ali_1990', category: 'Social', protectionLevel: 'normal', strength: 'medium' },
  ];
}
