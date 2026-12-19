import localforage from 'localforage';

// Configure localforage to use IndexedDB
localforage.config({
  name: 'ObsidianVault',
  storeName: 'vault_store',
  description: 'Offline secure storage for Obsidian Vault'
});

const VAULT_KEY_PREFIX = 'vault_data_';
const PANIC_VAULT_KEY_PREFIX = 'vault_data_alt_';
const SALT_KEY_PREFIX = 'master_salt_';
const PANIC_SALT_KEY_PREFIX = 'panic_salt_';

/**
 * Initialize or get the Master Salt.
 * We need a stable salt to derive the identical key every time.
 */
export async function getOrInitializeSalt(userId = 'default') {
  const saltKey = `${SALT_KEY_PREFIX}${userId}`;
  let saltBase64 = await localforage.getItem(saltKey);
  
  if (!saltBase64) {
    // Generate a new 16-byte salt
    const array = new Uint8Array(16);
    window.crypto.getRandomValues(array);
    
    // Convert to Base64 to store in DB
    let binary = '';
    for (let i = 0; i < array.byteLength; i++) {
      binary += String.fromCharCode(array[i]);
    }
    saltBase64 = window.btoa(binary);
    
    await localforage.setItem(saltKey, saltBase64);
  }
  
  // Convert Base64 back to Uint8Array for Argon2
  const binary = window.atob(saltBase64);
  const salt = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    salt[i] = binary.charCodeAt(i);
  }
  
  return salt;
}

/**
 * Save the encrypted vault payload
 */
export async function saveEncryptedVault(payload, isPanicMode = false, userId = 'default') {
  const key = isPanicMode ? `${PANIC_VAULT_KEY_PREFIX}${userId}` : `${VAULT_KEY_PREFIX}${userId}`;
  await localforage.setItem(key, payload);
}

/**
 * Load the encrypted vault payload
 */
export async function loadEncryptedVault(isPanicMode = false, userId = 'default') {
  const key = isPanicMode ? `${PANIC_VAULT_KEY_PREFIX}${userId}` : `${VAULT_KEY_PREFIX}${userId}`;
  return await localforage.getItem(key);
}

/**
 * Check if a vault already exists
 */
export async function hasExistingVault(userId = 'default') {
  const data = await localforage.getItem(`${VAULT_KEY_PREFIX}${userId}`);
  return data !== null;
}

/**
 * Initialize or get an isolated Salt for the decoy (Panic) vault.
 */
export async function getOrInitializePanicSalt(userId = 'default') {
  const saltKey = `${PANIC_SALT_KEY_PREFIX}${userId}`;
  let saltBase64 = await localforage.getItem(saltKey);

  if (!saltBase64) {
    const array = new Uint8Array(16);
    window.crypto.getRandomValues(array);

    let binary = '';
    for (let i = 0; i < array.byteLength; i++) {
      binary += String.fromCharCode(array[i]);
    }
    saltBase64 = window.btoa(binary);

    await localforage.setItem(saltKey, saltBase64);
  }

  const binary = window.atob(saltBase64);
  const salt = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    salt[i] = binary.charCodeAt(i);
  }

  return salt;
}

/**
 * Remove only the decoy (Panic) vault and its salt for a user.
 */
export async function removePanicVault(userId = 'default') {
  await localforage.removeItem(`${PANIC_VAULT_KEY_PREFIX}${userId}`);
  await localforage.removeItem(`${PANIC_SALT_KEY_PREFIX}${userId}`);
}

/**
 * Remove all vault data (real + decoy + salts) for a specific user.
 */
export async function removeUserVaultData(userId = 'default') {
  await localforage.removeItem(`${VAULT_KEY_PREFIX}${userId}`);
  await localforage.removeItem(`${SALT_KEY_PREFIX}${userId}`);
  await removePanicVault(userId);
}

/**
 * Encode Uint8Array to Base64 string.
 */
export function encodeBytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

/**
 * Decode Base64 string to Uint8Array.
 */
export function decodeBase64ToBytes(base64) {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Export a user's encrypted vault payload and salt from IndexedDB.
 */
export async function exportUserVaultBundle(userId = 'default', isPanicMode = false) {
  const vaultKey = isPanicMode ? `${PANIC_VAULT_KEY_PREFIX}${userId}` : `${VAULT_KEY_PREFIX}${userId}`;
  const saltKey = isPanicMode ? `${PANIC_SALT_KEY_PREFIX}${userId}` : `${SALT_KEY_PREFIX}${userId}`;
  const vault = await localforage.getItem(vaultKey);
  const salt = await localforage.getItem(saltKey);
  if (!vault || !salt) {
    return null;
  }
  return { vault, salt };
}

/**
 * Import a user's encrypted vault payload and salt into IndexedDB.
 */
export async function importUserVaultBundle(userId = 'default', bundle) {
  if (!bundle || !bundle.vault || !bundle.vault.ciphertext || !bundle.vault.iv || !bundle.salt) {
    throw new Error('Invalid vault bundle structure');
  }
  await localforage.setItem(`${VAULT_KEY_PREFIX}${userId}`, bundle.vault);
  await localforage.setItem(`${SALT_KEY_PREFIX}${userId}`, bundle.salt);
}

/**
 * Clear the entire vault and salt (DEV / RESET)
 */
export async function clearVault() {
  await localforage.clear();
}
