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

const DURESS_KEY = 'duress_hash';

export async function saveDuressHash(hash) {
  await localforage.setItem(DURESS_KEY, hash);
}

export async function getDuressHash() {
  return await localforage.getItem(DURESS_KEY);
}

/**
 * Clear the entire vault and salt (DEV / RESET)
 */
export async function clearVault() {
  await localforage.clear();
}
