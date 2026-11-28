pub mod calendar;
pub mod gmail;

use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

use crate::gemini::client_for;
use crate::reminders::now_ms;
use crate::settings;

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const SCOPES: &str = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/calendar.events";
const FILE: &str = "google.json";
const LOGIN_TIMEOUT_SECS: u64 = 180;
const DONE_PAGE: &str = "<html><meta charset=utf-8><body style=\"font-family:sans-serif;background:#111;color:#fc8\"><h2>Феномен подключён к Google. Вкладку можно закрыть.</h2></body></html>";

fn path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(FILE))
}

fn load(app: &AppHandle) -> Value {
    path(app)
        .ok()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null)
}

fn save(app: &AppHandle, value: &Value) -> Result<(), String> {
    std::fs::write(path(app)?, value.to_string()).map_err(|e| e.to_string())
}

fn http(app: &AppHandle) -> Result<reqwest::Client, String> {
    client_for(&settings::load(app).proxy)
}

fn wait_for_code(listener: TcpListener, state: &str) -> Result<String, String> {
    listener.set_nonblocking(false).map_err(|e| e.to_string())?;
    let deadline = std::time::Instant::now() + Duration::from_secs(LOGIN_TIMEOUT_SECS);
    while std::time::Instant::now() < deadline {
        let (mut stream, _) = listener.accept().map_err(|e| e.to_string())?;
        let mut line = String::new();
        BufReader::new(&stream).read_line(&mut line).map_err(|e| e.to_string())?;
        let query = line.split_whitespace().nth(1).and_then(|p| p.split_once('?')).map(|(_, q)| q.to_string()).unwrap_or_default();
        let parsed = reqwest::Url::parse(&format!("http://localhost/?{query}")).map_err(|e| e.to_string())?;
        let params: Vec<(String, String)> = parsed.query_pairs().into_owned().collect();
        let get = |k: &str| params.iter().find(|(n, _)| n == k).map(|(_, v)| v.clone());
        if get("state").as_deref() != Some(state) {
            continue;
        }
        let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\n\r\n{DONE_PAGE}");
        return get("code").ok_or_else(|| get("error").unwrap_or_else(|| "вход отменён".into()));
    }
    Err("не дождался входа в Google".into())
}

#[tauri::command]
pub async fn google_connect(app: AppHandle, client_id: String, client_secret: String) -> Result<(), String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let redirect = format!("http://127.0.0.1:{}", listener.local_addr().map_err(|e| e.to_string())?.port());
    let state = format!("{:x}", now_ms() ^ 0x5f3a_9c1d);
    let mut url = reqwest::Url::parse(AUTH_URL).map_err(|e| e.to_string())?;
    url.query_pairs_mut()
        .append_pair("client_id", client_id.trim())
        .append_pair("redirect_uri", &redirect)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent")
        .append_pair("state", &state);
    app.opener().open_url(url.as_str(), None::<&str>).map_err(|e| e.to_string())?;
    let code = tauri::async_runtime::spawn_blocking(move || wait_for_code(listener, &state))
        .await
        .map_err(|e| e.to_string())??;
    let resp: Value = http(&app)?
        .post(TOKEN_URL)
        .form(&[
            ("code", code.as_str()),
            ("client_id", client_id.trim()),
            ("client_secret", client_secret.trim()),
            ("redirect_uri", redirect.as_str()),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    let refresh = resp["refresh_token"].as_str().ok_or_else(|| format!("Google не выдал доступ: {}", resp["error_description"]))?;
    save(&app, &json!({
        "client_id": client_id.trim(), "client_secret": client_secret.trim(), "refresh_token": refresh,
        "access_token": resp["access_token"], "expires_at": now_ms() + resp["expires_in"].as_i64().unwrap_or(0) * 1000,
    }))
}

#[tauri::command]
pub fn google_status(app: AppHandle) -> bool {
    load(&app)["refresh_token"].is_string()
}

#[tauri::command]
pub fn google_disconnect(app: AppHandle) -> Result<(), String> {
    path(&app).and_then(|p| if p.exists() { std::fs::remove_file(p).map_err(|e| e.to_string()) } else { Ok(()) })
}

pub async fn token(app: &AppHandle) -> Result<String, String> {
    let mut data = load(app);
    if !data["refresh_token"].is_string() {
        return Err("Google не подключён: Настройки → Google → «Подключить»".into());
    }
    if data["expires_at"].as_i64().unwrap_or(0) > now_ms() + 60_000 {
        if let Some(t) = data["access_token"].as_str() {
            return Ok(t.to_string());
        }
    }
    let resp: Value = http(app)?
        .post(TOKEN_URL)
        .form(&[
            ("client_id", data["client_id"].as_str().unwrap_or_default()),
            ("client_secret", data["client_secret"].as_str().unwrap_or_default()),
            ("refresh_token", data["refresh_token"].as_str().unwrap_or_default()),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    let access = resp["access_token"].as_str().ok_or("Google отозвал доступ — подключи заново в настройках")?.to_string();
    data["access_token"] = json!(access);
    data["expires_at"] = json!(now_ms() + resp["expires_in"].as_i64().unwrap_or(3600) * 1000);
    save(app, &data)?;
    Ok(access)
}

pub async fn api(app: &AppHandle, method: reqwest::Method, url: &str, body: Option<Value>) -> Result<Value, String> {
    let token = token(app).await?;
    let mut req = http(app)?.request(method, url).bearer_auth(token).timeout(Duration::from_secs(25));
    if let Some(b) = body {
        req = req.json(&b);
    }
    let resp = req.send().await.map_err(|e| format!("нет связи с Google: {e}"))?;
    let status = resp.status();
    let val: Value = resp.json().await.unwrap_or(Value::Null);
    if !status.is_success() {
        return Err(format!("Google ответил {status}: {}", val["error"]["message"].as_str().unwrap_or("")));
    }
    Ok(val)
}
