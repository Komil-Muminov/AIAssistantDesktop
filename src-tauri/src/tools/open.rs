use serde_json::{json, Value};
use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_opener::OpenerExt;

use super::paths::{arg_str, must_exist, path_arg};
use super::ToolResult;

const FORBIDDEN_APP_CHARS: [char; 6] = ['&', '|', '<', '>', '^', '\n'];

pub fn open_path(app: &AppHandle, args: &Value) -> ToolResult {
    let path = path_arg(app, args, "path")?;
    must_exist(&path)?;
    app.opener()
        .open_path(path.display().to_string(), None::<&str>)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "opened": path.display().to_string() }))
}

pub fn open_url(app: &AppHandle, args: &Value) -> ToolResult {
    let raw = arg_str(args, "url")?;
    let url = if raw.starts_with("http://") || raw.starts_with("https://") {
        raw.to_string()
    } else {
        format!("https://{raw}")
    };
    app.opener().open_url(&url, None::<&str>).map_err(|e| e.to_string())?;
    Ok(json!({ "opened": url }))
}

#[cfg(windows)]
fn spawn_app(name: &str) -> std::io::Result<std::process::Child> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("cmd")
        .args(["/C", "start", "", name])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
}

#[cfg(not(windows))]
fn spawn_app(name: &str) -> std::io::Result<std::process::Child> {
    std::process::Command::new(name).spawn()
}

pub fn launch_app(args: &Value) -> ToolResult {
    let name = arg_str(args, "name")?;
    if name.contains(FORBIDDEN_APP_CHARS) {
        return Err("недопустимые символы в имени программы".into());
    }
    spawn_app(name).map_err(|e| e.to_string())?;
    Ok(json!({ "launched": name }))
}

pub fn read_clipboard(app: &AppHandle) -> ToolResult {
    let text = app
        .clipboard()
        .read_text()
        .map_err(|e| format!("буфер пуст или не текст: {e}"))?;
    Ok(json!({ "text": text }))
}

pub fn write_clipboard(app: &AppHandle, args: &Value) -> ToolResult {
    let text = args.get("text").and_then(Value::as_str).unwrap_or_default();
    app.clipboard().write_text(text.to_string()).map_err(|e| e.to_string())?;
    Ok(json!({ "copied_chars": text.chars().count() }))
}
