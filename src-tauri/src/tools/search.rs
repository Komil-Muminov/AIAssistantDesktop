use serde_json::{json, Value};
use std::path::PathBuf;
use std::time::{Duration, Instant};
use tauri::AppHandle;
use walkdir::DirEntry;

use super::paths::{known_folders, path_arg, resolve_path};
use super::ToolResult;

const MAX_READ_BYTES: usize = 200 * 1024;
const MAX_LIST: usize = 200;
const SEARCH_TIMEOUT: Duration = Duration::from_secs(6);
const SEARCH_DEPTH: usize = 10;
const SKIPPED_DIRS: [&str; 6] = ["node_modules", "AppData", "target", "__pycache__", "venv", ".venv"];

fn skip_dir(name: &str) -> bool {
    name.starts_with('.') || name.starts_with('$') || SKIPPED_DIRS.contains(&name)
}

fn search_roots(app: &AppHandle, args: &Value) -> Result<Vec<PathBuf>, String> {
    match args.get("directory").and_then(Value::as_str) {
        Some(d) if !d.trim().is_empty() => Ok(vec![resolve_path(app, d)?]),
        _ => Ok(known_folders(app)
            .into_iter()
            .filter(|(n, _)| *n != "home")
            .map(|(_, p)| p)
            .collect()),
    }
}

fn matches(entry: &DirEntry, words: &[&str], ext: &Option<String>) -> bool {
    let fname = entry.file_name().to_string_lossy().to_lowercase();
    if !words.iter().all(|w| fname.contains(w)) {
        return false;
    }
    ext.as_ref().is_none_or(|ext| {
        entry
            .path()
            .extension()
            .is_some_and(|e| e.to_string_lossy().to_lowercase() == *ext)
    })
}

fn describe(entry: &DirEntry) -> Value {
    let meta = entry.metadata().ok();
    json!({
        "path": entry.path().display().to_string(),
        "is_dir": entry.file_type().is_dir(),
        "size_bytes": meta.as_ref().filter(|m| m.is_file()).map(|m| m.len()),
    })
}

pub fn search_files(app: &AppHandle, args: &Value) -> ToolResult {
    let query = super::paths::arg_str(args, "query")?.to_lowercase();
    let words: Vec<&str> = query.split_whitespace().collect();
    let ext = args
        .get("extension")
        .and_then(Value::as_str)
        .map(|e| e.trim().trim_start_matches('.').to_lowercase())
        .filter(|e| !e.is_empty());
    let limit = args.get("max_results").and_then(Value::as_u64).unwrap_or(30).clamp(1, 100) as usize;
    let deadline = Instant::now() + SEARCH_TIMEOUT;
    let mut found = Vec::new();
    let mut timed_out = false;

    'roots: for root in search_roots(app, args)? {
        let walker = walkdir::WalkDir::new(root).max_depth(SEARCH_DEPTH).into_iter().filter_entry(|e| {
            e.depth() == 0 || !(e.file_type().is_dir() && skip_dir(&e.file_name().to_string_lossy()))
        });
        for entry in walker.flatten().filter(|e| e.depth() > 0) {
            if Instant::now() > deadline {
                timed_out = true;
                break 'roots;
            }
            if matches(&entry, &words, &ext) {
                found.push(describe(&entry));
            }
            if found.len() >= limit {
                break 'roots;
            }
        }
    }
    Ok(json!({ "results": found, "count": found.len(), "search_stopped_by_timeout": timed_out }))
}

pub fn list_directory(app: &AppHandle, args: &Value) -> ToolResult {
    let dir = path_arg(app, args, "path")?;
    let rd = std::fs::read_dir(&dir).map_err(|e| format!("не открыть {}: {e}", dir.display()))?;
    let entries: Vec<_> = rd.flatten().collect();
    let items: Vec<Value> = entries
        .iter()
        .take(MAX_LIST)
        .map(|entry| {
            let meta = entry.metadata().ok();
            json!({
                "name": entry.file_name().to_string_lossy(),
                "is_dir": meta.as_ref().is_some_and(|m| m.is_dir()),
                "size_bytes": meta.as_ref().filter(|m| m.is_file()).map(|m| m.len()),
            })
        })
        .collect();
    Ok(json!({ "path": dir.display().to_string(), "items": items, "total": entries.len() }))
}

pub fn read_text_file(app: &AppHandle, args: &Value) -> ToolResult {
    let path = path_arg(app, args, "path")?;
    let bytes = std::fs::read(&path).map_err(|e| format!("не прочитать {}: {e}", path.display()))?;
    let slice = &bytes[..bytes.len().min(MAX_READ_BYTES)];
    if slice.iter().take(4096).any(|b| *b == 0) {
        return Err("это не текстовый файл (бинарные данные)".into());
    }
    Ok(json!({
        "path": path.display().to_string(),
        "content": String::from_utf8_lossy(slice),
        "truncated": bytes.len() > MAX_READ_BYTES,
    }))
}
