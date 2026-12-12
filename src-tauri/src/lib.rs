use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::thread;
use uuid::Uuid;
use local_ip_address::local_ip;
use tiny_http::{Server, Response, Header};
use lazy_static::lazy_static;

lazy_static! {
    static ref SHARED_PASSWORDS: Arc<Mutex<HashMap<String, String>>> = Arc::new(Mutex::new(HashMap::new()));
}

fn start_server() {
    // Start HTTP server in a background thread
    thread::spawn(|| {
        let server = match Server::http("0.0.0.0:1337") {
            Ok(s) => s,
            Err(_) => return, // Silently fail if port 1337 is bound
        };

        for request in server.incoming_requests() {
            let url = request.url().to_string();
            
            if url.starts_with("/share/") {
                let token = url.replace("/share/", "");
                
                let mut map = SHARED_PASSWORDS.lock().unwrap();
                
                // Burn After Reading: remove() extracts and deletes in one step
                if let Some(password) = map.remove(&token) {
                    let html = format!(
                        "<html><head><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><style>body{{background:#050505;color:white;font-family:sans-serif;text-align:center;padding:50px;}} .pwd{{font-size:24px;color:#00ff41;padding:20px;border:1px solid #00ff41;border-radius:10px;margin-top:20px;font-family:monospace;word-break:break-all;}} .alert{{color:#ff4444;font-size:12px;margin-top:20px;}}</style></head><body><h2>Obsidian Vault</h2><p>Password securely retrieved over local network:</p><div class=\"pwd\">{}</div><p class=\"alert\">⚠️ This link has self-destructed. It can never be viewed again.</p></body></html>",
                        password
                    );
                    let response = Response::from_string(html)
                        .with_header(Header::from_bytes(&b"Content-Type"[..], &b"text/html"[..]).unwrap());
                    let _ = request.respond(response);
                } else {
                    let html = "<html><body style='background:#050505;color:white;text-align:center;padding:50px;font-family:sans-serif;'><h2>Error 404</h2><p>Link expired or invalid. Passwords self-destruct after being viewed once.</p></body></html>";
                    let response = Response::from_string(html).with_status_code(404)
                        .with_header(Header::from_bytes(&b"Content-Type"[..], &b"text/html"[..]).unwrap());
                    let _ = request.respond(response);
                }
            } else {
                let response = Response::from_string("Not Found").with_status_code(404);
                let _ = request.respond(response);
            }
        }
    });
}

#[tauri::command]
fn share_password(password: String) -> Result<String, String> {
    let token = Uuid::new_v4().to_string();
    {
        let mut map = SHARED_PASSWORDS.lock().unwrap();
        map.insert(token.clone(), password);
    }
    
    match local_ip() {
        Ok(ip) => {
            let url = format!("http://{}:1337/share/{}", ip, token);
            Ok(url)
        },
        Err(_) => Err("Could not detect local IP address".to_string())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Start local web server for secure QR sharing
    start_server();
    
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            use tauri::Manager;
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![share_password])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
