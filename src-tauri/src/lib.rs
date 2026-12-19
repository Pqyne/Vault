use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use lazy_static::lazy_static;
use local_ip_address::local_ip;
use tiny_http::{Header, Response, Server};
use uuid::Uuid;
use zeroize::Zeroizing;

mod panic_auth;

const SHARE_TTL: Duration = Duration::from_secs(60);
const MAX_SHARED_TOKENS: usize = 5;

struct SharedSecret {
    password: Zeroizing<String>,
    expires_at: Instant,
}

lazy_static! {
    static ref SHARED_PASSWORDS: Arc<Mutex<HashMap<String, SharedSecret>>> =
        Arc::new(Mutex::new(HashMap::new()));
    static ref SERVER_RUNNING: AtomicBool = AtomicBool::new(false);
}

fn html_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#x27;"),
            _ => out.push(ch),
        }
    }
    out
}

fn purge_expired_shares(map: &mut HashMap<String, SharedSecret>) {
    let now = Instant::now();
    map.retain(|_, v| v.expires_at > now);
}

fn add_security_headers(mut response: Response<std::io::Cursor<Vec<u8>>>) -> Response<std::io::Cursor<Vec<u8>>> {
    let headers = [
        ("Content-Type", "text/html; charset=utf-8"),
        ("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'"),
        ("X-Content-Type-Options", "nosniff"),
        ("Cache-Control", "no-store, no-cache, must-revalidate"),
    ];
    for (name, val) in headers {
        if let Ok(h) = Header::from_bytes(name.as_bytes(), val.as_bytes()) {
            response = response.with_header(h);
        }
    }
    response
}

fn ensure_server_running() {
    if SERVER_RUNNING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }

    thread::spawn(|| {
        let server = match Server::http("0.0.0.0:1337") {
            Ok(s) => s,
            Err(_) => {
                SERVER_RUNNING.store(false, Ordering::SeqCst);
                return;
            }
        };

        loop {
            let has_active = match SHARED_PASSWORDS.lock() {
                Ok(mut map) => {
                    purge_expired_shares(&mut map);
                    !map.is_empty()
                }
                Err(_) => false,
            };

            if !has_active {
                break;
            }

            match server.recv_timeout(Duration::from_secs(2)) {
                Ok(Some(request)) => {
                    let url = request.url().to_string();
                    if let Some(token) = url.strip_prefix("/share/") {
                        let secret = match SHARED_PASSWORDS.lock() {
                            Ok(mut map) => {
                                purge_expired_shares(&mut map);
                                map.remove(token)
                            }
                            Err(_) => None,
                        };

                        if let Some(secret) = secret {
                            let escaped = html_escape(&secret.password);
                            let html = format!(
                                "<html><head><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><style>body{{background:#050505;color:white;font-family:sans-serif;text-align:center;padding:50px;}} .pwd{{font-size:24px;color:#00ff41;padding:20px;border:1px solid #00ff41;border-radius:10px;margin-top:20px;font-family:monospace;word-break:break-all;}} .alert{{color:#ff4444;font-size:12px;margin-top:20px;}}</style></head><body><h2>Obsidian Vault</h2><p>Password securely retrieved over local network:</p><div class=\"pwd\">{}</div><p class=\"alert\">This link has self-destructed. It can never be viewed again.</p></body></html>",
                                escaped
                            );
                            let response = add_security_headers(Response::from_string(html));
                            let _ = request.respond(response);
                        } else {
                            let html = "<html><body style='background:#050505;color:white;text-align:center;padding:50px;font-family:sans-serif;'><h2>Error 404</h2><p>Link expired or invalid. Passwords self-destruct after being viewed once.</p></body></html>";
                            let response = add_security_headers(
                                Response::from_string(html).with_status_code(404),
                            );
                            let _ = request.respond(response);
                        }
                    } else {
                        let response = add_security_headers(
                            Response::from_string("Not Found").with_status_code(404),
                        );
                        let _ = request.respond(response);
                    }
                }
                Ok(None) => continue,
                Err(_) => break,
            }
        }

        SERVER_RUNNING.store(false, Ordering::SeqCst);
    });
}

#[tauri::command]
fn share_password(password: String) -> Result<String, String> {
    let token = Uuid::new_v4().to_string();
    let password = Zeroizing::new(password);
    {
        let mut map = SHARED_PASSWORDS
            .lock()
            .map_err(|_| "Share store lock error".to_string())?;
        purge_expired_shares(&mut map);

        if map.len() >= MAX_SHARED_TOKENS {
            if let Some(oldest_key) = map
                .iter()
                .min_by_key(|(_, v)| v.expires_at)
                .map(|(k, _)| k.clone())
            {
                map.remove(&oldest_key);
            }
        }

        map.insert(
            token.clone(),
            SharedSecret {
                password,
                expires_at: Instant::now() + SHARE_TTL,
            },
        );
    }

    ensure_server_running();

    match local_ip() {
        Ok(ip) => Ok(format!("http://{}:1337/share/{}", ip, token)),
        Err(_) => Err("Could not detect local IP address".to_string()),
    }
}

#[tauri::command]
fn cancel_share() -> Result<(), String> {
    let mut map = SHARED_PASSWORDS
        .lock()
        .map_err(|_| "Share store lock error".to_string())?;
    map.clear();
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            share_password,
            cancel_share,
            panic_auth::panic_get_status,
            panic_auth::panic_set_password,
            panic_auth::panic_verify_password,
            panic_auth::panic_disable,
            panic_auth::panic_delete_user,
            panic_auth::cooldown_get_status,
            panic_auth::cooldown_record_failure,
            panic_auth::cooldown_reset,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_html_escape_prevents_xss() {
        let payload = "<script>alert('xss' & \"1\")</script>";
        let escaped = html_escape(payload);
        assert!(!escaped.contains('<'));
        assert!(!escaped.contains('>'));
        assert!(escaped.contains("&lt;script&gt;"));
        assert!(escaped.contains("&amp;"));
        assert!(escaped.contains("&quot;"));
        assert!(escaped.contains("&#x27;"));
    }
}
