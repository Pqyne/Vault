use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use lazy_static::lazy_static;
use rand_core::{OsRng, RngCore};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use zeroize::Zeroizing;

const STORE_FILENAME: &str = "security_state.enc";
const LEGACY_STORE_FILENAME: &str = "panic_store.enc";
const STORE_AAD: &[u8] = b"obsidian-vault-security-state-v2";
const LEGACY_STORE_AAD: &[u8] = b"obsidian-vault-panic-store-v1";
const KEYRING_SERVICE: &str = "com.vault.desktop.keystore";
const KEYRING_USER: &str = "local_state_key_v1";
const LEGACY_KEYRING_SERVICE: &str = "obsidian_vault_panic_dek";
const LEGACY_KEYRING_USER: &str = "panic_store_master_key_v1";
const MIN_PANIC_PASSWORD_LEN: usize = 6;
const DUMMY_SALT_B64: &str = "AAAAAAAAAAAAAAAAAAAAAA";

#[derive(Clone)]
struct ActiveSession {
    user_id: String,
    token: Zeroizing<String>,
    is_panic: bool,
}

lazy_static! {
    static ref STORE_LOCK: Mutex<()> = Mutex::new(());
    static ref MONOTONIC_LOCKOUTS: Mutex<HashMap<String, Instant>> = Mutex::new(HashMap::new());
    static ref ACTIVE_SESSION: Mutex<Option<ActiveSession>> = Mutex::new(None);
}

#[derive(Serialize, Deserialize, Clone)]
struct PanicRecord {
    phc_hash: String,
    created_at: u64,
    updated_at: u64,
    version: u8,
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct CooldownRecord {
    failed_attempts: u32,
    lockout_until_unix: u64,
    last_seen_unix: u64,
}

#[derive(Serialize, Deserialize, Default)]
struct PanicStoreData {
    version: u8,
    #[serde(default)]
    records: HashMap<String, PanicRecord>,
    #[serde(default)]
    cooldowns: HashMap<String, CooldownRecord>,
}

#[derive(Serialize, Deserialize)]
struct EncryptedEnvelope {
    v: u8,
    nonce: String,
    ct: String,
}

#[derive(Serialize)]
pub struct PanicStatus {
    pub configured: bool,
    pub updated_at: Option<u64>,
}

#[derive(Serialize)]
pub struct CooldownStatus {
    pub failed_attempts: u32,
    pub remaining_seconds: u64,
}

fn current_unix_timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn get_cooldown_duration(attempts: u32) -> u64 {
    match attempts {
        0..=3 => 0,
        4 => 30,
        5 => 120,
        6 => 900,
        _ => 3600,
    }
}

fn build_argon2() -> Result<Argon2<'static>, String> {
    let params = Params::new(65536, 3, 1, Some(32))
        .map_err(|e| format!("Argon2 params error: {}", e))?;
    Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, params))
}

fn hash_password(password: &str) -> Result<String, String> {
    let argon2 = build_argon2()?;
    let salt = SaltString::generate(&mut OsRng);
    let hash = argon2
        .hash_password(password.as_bytes(), &salt)
        .map_err(|e| format!("Password hashing failed: {}", e))?;
    Ok(hash.to_string())
}

fn verify_password_hash(candidate: &str, phc_hash: &str) -> bool {
    let Ok(argon2) = build_argon2() else {
        return false;
    };
    let Ok(parsed_hash) = PasswordHash::new(phc_hash) else {
        return false;
    };
    argon2
        .verify_password(candidate.as_bytes(), &parsed_hash)
        .is_ok()
}

fn dummy_argon2_work(candidate: &str) {
    if let Ok(argon2) = build_argon2() {
        if let Ok(salt) = SaltString::from_b64(DUMMY_SALT_B64) {
            let _ = argon2.hash_password(candidate.as_bytes(), &salt);
        }
    }
}

fn get_or_create_dek() -> Result<Zeroizing<[u8; 32]>, String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)
        .map_err(|e| format!("Keyring initialization failed: {}", e))?;

    match entry.get_password() {
        Ok(encoded) => {
            let encoded = Zeroizing::new(encoded);
            let decoded = BASE64
                .decode(encoded.as_bytes())
                .map_err(|e| format!("Invalid DEK encoding in keyring: {}", e))?;
            if decoded.len() != 32 {
                return Err("Invalid DEK length in keyring".to_string());
            }
            let mut key = Zeroizing::new([0u8; 32]);
            key.copy_from_slice(&decoded);
            Ok(key)
        }
        Err(keyring::Error::NoEntry) => {
            let mut key = Zeroizing::new([0u8; 32]);
            OsRng.fill_bytes(&mut *key);
            let encoded = Zeroizing::new(BASE64.encode(&*key));
            entry
                .set_password(&encoded)
                .map_err(|e| format!("Failed to store DEK in OS keyring: {}", e))?;
            Ok(key)
        }
        Err(e) => Err(format!("Failed to read DEK from OS keyring: {}", e)),
    }
}

fn try_read_legacy_dek() -> Option<Zeroizing<[u8; 32]>> {
    let entry = keyring::Entry::new(LEGACY_KEYRING_SERVICE, LEGACY_KEYRING_USER).ok()?;
    let encoded = Zeroizing::new(entry.get_password().ok()?);
    let decoded = BASE64.decode(encoded.as_bytes()).ok()?;
    if decoded.len() != 32 {
        return None;
    }
    let mut key = Zeroizing::new([0u8; 32]);
    key.copy_from_slice(&decoded);
    Some(key)
}

fn store_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("Failed to resolve app local data dir: {}", e))?;
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create app local data dir: {}", e))?;
    Ok(dir.join(STORE_FILENAME))
}

fn migrate_legacy_store_if_needed(new_path: &Path, new_dek: &[u8; 32]) {
    if new_path.exists() {
        return;
    }
    let Some(dir) = new_path.parent() else {
        return;
    };
    let legacy_path = dir.join(LEGACY_STORE_FILENAME);
    if !legacy_path.exists() {
        return;
    }
    let Some(legacy_dek) = try_read_legacy_dek() else {
        return;
    };
    let Ok(bytes) = fs::read(&legacy_path) else {
        return;
    };
    if let Ok(mut data) = decrypt_store_with_aad(&bytes, &legacy_dek, LEGACY_STORE_AAD) {
        data.version = 2;
        if save_store_at(new_path, &data, new_dek).is_ok() {
            let _ = fs::remove_file(&legacy_path);
            if let Ok(entry) = keyring::Entry::new(LEGACY_KEYRING_SERVICE, LEGACY_KEYRING_USER) {
                let _ = entry.delete_credential();
            }
        }
    }
}

fn encrypt_store(data: &PanicStoreData, dek: &[u8; 32]) -> Result<Vec<u8>, String> {
    let plaintext = Zeroizing::new(
        serde_json::to_vec(data).map_err(|e| format!("Serialize error: {}", e))?,
    );
    let cipher =
        Aes256Gcm::new_from_slice(dek).map_err(|e| format!("Cipher init error: {}", e))?;

    let mut nonce_bytes = [0u8; 12];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(
            nonce,
            Payload {
                msg: plaintext.as_slice(),
                aad: STORE_AAD,
            },
        )
        .map_err(|e| format!("Encryption error: {}", e))?;

    let envelope = EncryptedEnvelope {
        v: 1,
        nonce: BASE64.encode(nonce_bytes),
        ct: BASE64.encode(ciphertext),
    };

    serde_json::to_vec(&envelope).map_err(|e| format!("Envelope serialize error: {}", e))
}

fn decrypt_store_with_aad(
    bytes: &[u8],
    dek: &[u8; 32],
    aad: &[u8],
) -> Result<PanicStoreData, String> {
    let envelope: EncryptedEnvelope =
        serde_json::from_slice(bytes).map_err(|e| format!("Invalid store envelope: {}", e))?;
    if envelope.v != 1 {
        return Err(format!("Unsupported store version: {}", envelope.v));
    }

    let nonce_bytes = BASE64
        .decode(envelope.nonce.as_bytes())
        .map_err(|e| format!("Invalid nonce encoding: {}", e))?;
    if nonce_bytes.len() != 12 {
        return Err("Invalid nonce length".to_string());
    }

    let ciphertext = BASE64
        .decode(envelope.ct.as_bytes())
        .map_err(|e| format!("Invalid ciphertext encoding: {}", e))?;

    let cipher =
        Aes256Gcm::new_from_slice(dek).map_err(|e| format!("Cipher init error: {}", e))?;
    let nonce = Nonce::from_slice(&nonce_bytes);

    let plaintext = Zeroizing::new(
        cipher
            .decrypt(
                nonce,
                Payload {
                    msg: ciphertext.as_slice(),
                    aad,
                },
            )
            .map_err(|_| "Store decryption or integrity check failed".to_string())?,
    );

    serde_json::from_slice(&plaintext).map_err(|e| format!("Store JSON parse error: {}", e))
}

fn decrypt_store(bytes: &[u8], dek: &[u8; 32]) -> Result<PanicStoreData, String> {
    decrypt_store_with_aad(bytes, dek, STORE_AAD)
}

fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp_path = path.with_extension("enc.tmp");
    let bak_path = path.with_extension("enc.bak");

    {
        let mut file =
            File::create(&tmp_path).map_err(|e| format!("Failed to create temp file: {}", e))?;
        file.write_all(bytes)
            .map_err(|e| format!("Failed to write temp file: {}", e))?;
        file.sync_all()
            .map_err(|e| format!("Failed to sync temp file: {}", e))?;
    }

    if path.exists() {
        if bak_path.exists() {
            let _ = fs::remove_file(&bak_path);
        }
        fs::rename(path, &bak_path)
            .map_err(|e| format!("Failed to backup existing store: {}", e))?;
        if let Err(e) = fs::rename(&tmp_path, path) {
            let _ = fs::rename(&bak_path, path);
            return Err(format!("Failed to replace store atomically: {}", e));
        }
        let _ = fs::remove_file(&bak_path);
    } else {
        fs::rename(&tmp_path, path)
            .map_err(|e| format!("Failed to move temp store into place: {}", e))?;
    }

    Ok(())
}

fn load_store_at(path: &Path, dek: &[u8; 32]) -> Result<PanicStoreData, String> {
    if !path.exists() {
        return Ok(PanicStoreData {
            version: 2,
            records: HashMap::new(),
            cooldowns: HashMap::new(),
        });
    }
    let bytes = fs::read(path).map_err(|e| format!("Failed to read store file: {}", e))?;
    decrypt_store(&bytes, dek)
}

fn save_store_at(path: &Path, data: &PanicStoreData, dek: &[u8; 32]) -> Result<(), String> {
    let encrypted = encrypt_store(data, dek)?;
    write_atomic(path, &encrypted)
}

fn set_password_at(
    path: &Path,
    dek: &[u8; 32],
    user_id: &str,
    panic_password: &str,
) -> Result<(), String> {
    let user_id = user_id.trim();
    if user_id.is_empty() {
        return Err("User ID cannot be empty".to_string());
    }
    if panic_password.chars().count() < MIN_PANIC_PASSWORD_LEN {
        return Err(format!(
            "Panic password must be at least {} characters",
            MIN_PANIC_PASSWORD_LEN
        ));
    }

    let mut store = load_store_at(path, dek)?;
    let now = current_unix_timestamp();
    let phc_hash = hash_password(panic_password)?;
    let created_at = store
        .records
        .get(user_id)
        .map(|r| r.created_at)
        .unwrap_or(now);

    store.version = 2;
    store.records.insert(
        user_id.to_string(),
        PanicRecord {
            phc_hash,
            created_at,
            updated_at: now,
            version: 1,
        },
    );

    save_store_at(path, &store, dek)
}

fn verify_password_at(
    path: &Path,
    dek: &[u8; 32],
    user_id: &str,
    candidate: &str,
) -> Result<bool, String> {
    if !path.exists() {
        dummy_argon2_work(candidate);
        return Ok(false);
    }

    let store = load_store_at(path, dek)?;
    match store.records.get(user_id.trim()) {
        Some(record) => Ok(verify_password_hash(candidate, &record.phc_hash)),
        None => {
            dummy_argon2_work(candidate);
            Ok(false)
        }
    }
}

fn get_status_at(path: &Path, dek: &[u8; 32], user_id: &str) -> Result<PanicStatus, String> {
    if !path.exists() {
        return Ok(PanicStatus {
            configured: false,
            updated_at: None,
        });
    }
    let store = load_store_at(path, dek)?;
    match store.records.get(user_id.trim()) {
        Some(record) => Ok(PanicStatus {
            configured: true,
            updated_at: Some(record.updated_at),
        }),
        None => Ok(PanicStatus {
            configured: false,
            updated_at: None,
        }),
    }
}

fn remove_user_at(
    path: &Path,
    dek: &[u8; 32],
    user_id: &str,
    clear_cooldown: bool,
) -> Result<(), String> {
    if !path.exists() {
        return Ok(());
    }
    let uid = user_id.trim();
    let mut store = load_store_at(path, dek)?;
    let mut changed = store.records.remove(uid).is_some();
    if clear_cooldown {
        changed |= store.cooldowns.remove(uid).is_some();
        if let Ok(mut mono) = MONOTONIC_LOCKOUTS.lock() {
            mono.remove(uid);
        }
    }
    if changed {
        save_store_at(path, &store, dek)?;
    }
    Ok(())
}

fn effective_remaining_seconds(rec: &CooldownRecord, now_unix: u64, user_id: &str) -> u64 {
    let effective_now = now_unix.max(rec.last_seen_unix);
    let unix_rem = rec.lockout_until_unix.saturating_sub(effective_now);

    let mono_rem = MONOTONIC_LOCKOUTS
        .lock()
        .ok()
        .and_then(|map| {
            map.get(user_id).map(|deadline| {
                let now_inst = Instant::now();
                if *deadline > now_inst {
                    deadline.duration_since(now_inst).as_secs().max(1)
                } else {
                    0
                }
            })
        })
        .unwrap_or(0);

    unix_rem.max(mono_rem)
}

fn cooldown_get_status_at(
    path: &Path,
    dek: &[u8; 32],
    user_id: &str,
    now_unix: u64,
) -> Result<CooldownStatus, String> {
    let uid = user_id.trim();
    let store = load_store_at(path, dek)?;
    let Some(rec) = store.cooldowns.get(uid) else {
        return Ok(CooldownStatus {
            failed_attempts: 0,
            remaining_seconds: 0,
        });
    };

    let remaining = effective_remaining_seconds(rec, now_unix, uid);
    if remaining > 0 {
        if let Ok(mut mono) = MONOTONIC_LOCKOUTS.lock() {
            mono.entry(uid.to_string())
                .or_insert_with(|| Instant::now() + Duration::from_secs(remaining));
        }
    }

    Ok(CooldownStatus {
        failed_attempts: rec.failed_attempts,
        remaining_seconds: remaining,
    })
}

fn cooldown_record_failure_at(
    path: &Path,
    dek: &[u8; 32],
    user_id: &str,
    now_unix: u64,
) -> Result<CooldownStatus, String> {
    let uid = user_id.trim();
    let mut store = load_store_at(path, dek)?;
    let mut rec = store.cooldowns.get(uid).cloned().unwrap_or_default();

    rec.failed_attempts = rec.failed_attempts.saturating_add(1);
    let effective_now = now_unix.max(rec.last_seen_unix);
    rec.last_seen_unix = effective_now;

    let duration = get_cooldown_duration(rec.failed_attempts);
    if duration > 0 {
        rec.lockout_until_unix = effective_now.saturating_add(duration);
        if let Ok(mut mono) = MONOTONIC_LOCKOUTS.lock() {
            mono.insert(uid.to_string(), Instant::now() + Duration::from_secs(duration));
        }
    }

    let remaining = effective_remaining_seconds(&rec, now_unix, uid);
    let attempts = rec.failed_attempts;

    store.version = 2;
    store.cooldowns.insert(uid.to_string(), rec);
    save_store_at(path, &store, dek)?;

    Ok(CooldownStatus {
        failed_attempts: attempts,
        remaining_seconds: remaining,
    })
}

fn cooldown_reset_at(path: &Path, dek: &[u8; 32], user_id: &str) -> Result<(), String> {
    let uid = user_id.trim();
    if let Ok(mut mono) = MONOTONIC_LOCKOUTS.lock() {
        mono.remove(uid);
    }
    if !path.exists() {
        return Ok(());
    }
    let mut store = load_store_at(path, dek)?;
    if store.cooldowns.remove(uid).is_some() {
        save_store_at(path, &store, dek)?;
    }
    Ok(())
}

fn set_active_session(user_id: &str, is_panic: bool) -> String {
    let token = uuid::Uuid::new_v4().to_string();
    if let Ok(mut guard) = ACTIVE_SESSION.lock() {
        *guard = Some(ActiveSession {
            user_id: user_id.trim().to_string(),
            token: Zeroizing::new(token.clone()),
            is_panic,
        });
    }
    token
}

fn validate_real_session(user_id: &str, session_token: &str) -> Result<(), String> {
    let guard = ACTIVE_SESSION
        .lock()
        .map_err(|_| "Session lock poisoned".to_string())?;
    let Some(session) = guard.as_ref() else {
        return Err("Unauthorized session".to_string());
    };
    if session.is_panic || session.user_id != user_id.trim() || session.token.as_str() != session_token {
        return Err("Unauthorized session".to_string());
    }
    Ok(())
}

fn is_active_panic_session() -> bool {
    ACTIVE_SESSION
        .lock()
        .ok()
        .and_then(|g| g.as_ref().map(|s| s.is_panic))
        .unwrap_or(false)
}

#[tauri::command]
pub fn auth_begin_session(app: AppHandle, user_id: String) -> Result<String, String> {
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    cooldown_reset_at(&path, &dek, &user_id)?;
    Ok(set_active_session(&user_id, false))
}

#[tauri::command]
pub fn auth_end_session() -> Result<(), String> {
    if let Ok(mut guard) = ACTIVE_SESSION.lock() {
        *guard = None;
    }
    Ok(())
}

#[tauri::command]
pub fn panic_get_status(app: AppHandle, user_id: String) -> Result<PanicStatus, String> {
    if is_active_panic_session() {
        return Ok(PanicStatus {
            configured: false,
            updated_at: None,
        });
    }
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    get_status_at(&path, &dek, &user_id)
}

#[tauri::command]
pub fn panic_set_password(
    app: AppHandle,
    user_id: String,
    panic_password: String,
    session_token: String,
) -> Result<(), String> {
    let panic_password = Zeroizing::new(panic_password);
    validate_real_session(&user_id, &session_token)?;
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    set_password_at(&path, &dek, &user_id, &panic_password)
}

#[tauri::command]
pub fn panic_verify_password(
    app: AppHandle,
    user_id: String,
    candidate: String,
) -> Result<bool, String> {
    let candidate = Zeroizing::new(candidate);
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    let matched = verify_password_at(&path, &dek, &user_id, &candidate)?;
    if matched {
        set_active_session(&user_id, true);
    }
    Ok(matched)
}

#[tauri::command]
pub fn panic_disable(
    app: AppHandle,
    user_id: String,
    session_token: String,
) -> Result<(), String> {
    validate_real_session(&user_id, &session_token)?;
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    remove_user_at(&path, &dek, &user_id, false)
}

#[tauri::command]
pub fn panic_delete_user(app: AppHandle, user_id: String) -> Result<(), String> {
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    remove_user_at(&path, &dek, &user_id, true)
}

#[tauri::command]
pub fn cooldown_get_status(app: AppHandle, user_id: String) -> Result<CooldownStatus, String> {
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    cooldown_get_status_at(&path, &dek, &user_id, current_unix_timestamp())
}

#[tauri::command]
pub fn cooldown_record_failure(app: AppHandle, user_id: String) -> Result<CooldownStatus, String> {
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    cooldown_record_failure_at(&path, &dek, &user_id, current_unix_timestamp())
}

#[tauri::command]
pub fn cooldown_reset(app: AppHandle, user_id: String) -> Result<(), String> {
    let _guard = STORE_LOCK
        .lock()
        .map_err(|_| "Store lock poisoned".to_string())?;
    let path = store_path(&app)?;
    let dek = get_or_create_dek()?;
    migrate_legacy_store_if_needed(&path, &dek);
    cooldown_reset_at(&path, &dek, &user_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    fn temp_store_path(name: &str) -> PathBuf {
        let mut p = env::temp_dir();
        p.push(format!("obsidian_vault_test_{}_{}.enc", name, uuid::Uuid::new_v4()));
        p
    }

    #[test]
    fn test_hash_and_verify_argon2id() {
        let h1 = hash_password("MyPanic#2026").expect("hash 1");
        let h2 = hash_password("MyPanic#2026").expect("hash 2");
        assert_ne!(h1, h2, "Each hash must use a unique salt");
        assert!(verify_password_hash("MyPanic#2026", &h1));
        assert!(!verify_password_hash("WrongPass", &h1));
    }

    #[test]
    fn test_encrypt_decrypt_roundtrip_and_tamper_detection() {
        let dek = [42u8; 32];
        let mut data = PanicStoreData {
            version: 2,
            records: HashMap::new(),
            cooldowns: HashMap::new(),
        };
        data.records.insert(
            "user1".to_string(),
            PanicRecord {
                phc_hash: "phc".to_string(),
                created_at: 100,
                updated_at: 100,
                version: 1,
            },
        );

        let encrypted = encrypt_store(&data, &dek).expect("encrypt");
        let decrypted = decrypt_store(&encrypted, &dek).expect("decrypt");
        assert_eq!(decrypted.records.get("user1").unwrap().phc_hash, "phc");

        let mut env_json: serde_json::Value = serde_json::from_slice(&encrypted).unwrap();
        let mut ct = BASE64
            .decode(env_json["ct"].as_str().unwrap().as_bytes())
            .unwrap();
        ct[0] ^= 0xFF;
        env_json["ct"] = serde_json::Value::String(BASE64.encode(ct));
        let tampered = serde_json::to_vec(&env_json).unwrap();
        assert!(decrypt_store(&tampered, &dek).is_err());
    }

    #[test]
    fn test_store_lifecycle_multi_user_and_atomic_replace() {
        let path = temp_store_path("lifecycle");
        let dek = [7u8; 32];

        set_password_at(&path, &dek, "alice", "AlicePanic99").unwrap();
        set_password_at(&path, &dek, "bob", "BobPanic88").unwrap();

        assert!(verify_password_at(&path, &dek, "alice", "AlicePanic99").unwrap());
        assert!(!verify_password_at(&path, &dek, "alice", "BobPanic88").unwrap());
        assert!(verify_password_at(&path, &dek, "bob", "BobPanic88").unwrap());

        set_password_at(&path, &dek, "alice", "AliceNew77").unwrap();
        assert!(!verify_password_at(&path, &dek, "alice", "AlicePanic99").unwrap());
        assert!(verify_password_at(&path, &dek, "alice", "AliceNew77").unwrap());

        remove_user_at(&path, &dek, "alice", true).unwrap();
        assert!(!get_status_at(&path, &dek, "alice").unwrap().configured);
        assert!(get_status_at(&path, &dek, "bob").unwrap().configured);

        let _ = fs::remove_file(&path);
    }

    #[test]
    fn test_reject_short_password() {
        let path = temp_store_path("short");
        let dek = [9u8; 32];
        assert!(set_password_at(&path, &dek, "alice", "12345").is_err());
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn test_cooldown_progression_rollback_and_reset() {
        let path = temp_store_path("cooldown");
        let dek = [11u8; 32];
        let uid = "cooldown_user";

        assert_eq!(cooldown_record_failure_at(&path, &dek, uid, 1000).unwrap().remaining_seconds, 0);
        assert_eq!(cooldown_record_failure_at(&path, &dek, uid, 1001).unwrap().remaining_seconds, 0);
        assert_eq!(cooldown_record_failure_at(&path, &dek, uid, 1002).unwrap().remaining_seconds, 0);
        assert_eq!(cooldown_record_failure_at(&path, &dek, uid, 1003).unwrap().remaining_seconds, 30);

        // Clock rolled backward to 500 must NOT reduce remaining cooldown
        let status_rollback = cooldown_get_status_at(&path, &dek, uid, 500).unwrap();
        assert!(status_rollback.remaining_seconds >= 30);

        // 5th failure -> 120s
        assert_eq!(cooldown_record_failure_at(&path, &dek, uid, 1040).unwrap().remaining_seconds, 120);

        // Reset clears attempts and remaining
        cooldown_reset_at(&path, &dek, uid).unwrap();
        let after_reset = cooldown_get_status_at(&path, &dek, uid, 1050).unwrap();
        assert_eq!(after_reset.failed_attempts, 0);
        assert_eq!(after_reset.remaining_seconds, 0);

        let _ = fs::remove_file(&path);
    }

    #[test]
    fn test_session_guard_blocks_panic_and_wrong_token() {
        let _ = auth_end_session();
        assert!(validate_real_session("alice", "any").is_err());

        let token = set_active_session("alice", false);
        assert!(validate_real_session("alice", &token).is_ok());
        assert!(validate_real_session("bob", &token).is_err());
        assert!(validate_real_session("alice", "wrong-token").is_err());

        let panic_tok = set_active_session("alice", true);
        assert!(is_active_panic_session());
        assert!(validate_real_session("alice", &panic_tok).is_err());

        let _ = auth_end_session();
    }
}
