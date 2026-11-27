use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tauri::AppHandle;

use super::paths::{is_protected, must_exist, path_arg};
use super::ToolResult;

fn ensure_parent(path: &Path) -> Result<(), String> {
    match path.parent() {
        Some(parent) => std::fs::create_dir_all(parent).map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

fn move_target(from: &Path, to: PathBuf) -> PathBuf {
    match (to.is_dir(), from.file_name()) {
        (true, Some(name)) => to.join(name),
        _ => to,
    }
}

fn move_across_drives(from: &Path, to: &Path) -> Result<(), String> {
    if !from.is_file() {
        return Err("не удалось переместить папку (возможно, другой диск)".into());
    }
    std::fs::copy(from, to).map_err(|e| e.to_string())?;
    std::fs::remove_file(from).map_err(|e| e.to_string())
}

pub fn create_folder(app: &AppHandle, args: &Value) -> ToolResult {
    let path = path_arg(app, args, "path")?;
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    Ok(json!({ "created": path.display().to_string() }))
}

pub fn move_path(app: &AppHandle, args: &Value) -> ToolResult {
    let from = path_arg(app, args, "from")?;
    must_exist(&from)?;
    let to = move_target(&from, path_arg(app, args, "to")?);
    if to.exists() {
        return Err(format!("уже существует: {} — не перезаписываю", to.display()));
    }
    ensure_parent(&to)?;
    if std::fs::rename(&from, &to).is_err() {
        move_across_drives(&from, &to)?;
    }
    Ok(json!({ "from": from.display().to_string(), "to": to.display().to_string() }))
}

pub fn delete_to_trash(app: &AppHandle, args: &Value) -> ToolResult {
    let path = path_arg(app, args, "path")?;
    must_exist(&path)?;
    if is_protected(app, &path) {
        return Err("эту папку удалять нельзя".into());
    }
    trash::delete(&path).map_err(|e| e.to_string())?;
    Ok(json!({ "moved_to_recycle_bin": path.display().to_string() }))
}

pub fn write_text_file(app: &AppHandle, args: &Value) -> ToolResult {
    let path = path_arg(app, args, "path")?;
    let content = args.get("content").and_then(Value::as_str).unwrap_or_default();
    ensure_parent(&path)?;
    std::fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(json!({ "written": path.display().to_string(), "bytes": content.len() }))
}
