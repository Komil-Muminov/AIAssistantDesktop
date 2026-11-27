use serde_json::Value;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

pub const HISTORY: &str = "history";
pub const MEMORY: &str = "memory";
pub const REMINDERS: &str = "reminders";
const ALLOWED: [&str; 3] = [HISTORY, MEMORY, REMINDERS];

static LOCK: Mutex<()> = Mutex::new(());

fn file(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    if !ALLOWED.contains(&name) {
        return Err(format!("неизвестное хранилище «{name}»"));
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{name}.json")))
}

pub fn read(app: &AppHandle, name: &str) -> Value {
    let _guard = LOCK.lock();
    file(app, name)
        .ok()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or(Value::Null)
}

pub fn write(app: &AppHandle, name: &str, value: &Value) -> Result<(), String> {
    let _guard = LOCK.lock();
    let json = serde_json::to_string(value).map_err(|e| e.to_string())?;
    std::fs::write(file(app, name)?, json).map_err(|e| e.to_string())
}

pub fn read_list(app: &AppHandle, name: &str) -> Vec<Value> {
    read(app, name).as_array().cloned().unwrap_or_default()
}

#[tauri::command]
pub fn store_get(app: AppHandle, name: String) -> Value {
    read(&app, &name)
}

#[tauri::command]
pub fn store_set(app: AppHandle, name: String, value: Value) -> Result<(), String> {
    write(&app, &name, &value)
}
