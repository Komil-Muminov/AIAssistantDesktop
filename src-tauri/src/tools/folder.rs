use base64::Engine;
use serde_json::{json, Value};
use tauri::AppHandle;

use super::document::{docx_text, mime_for};
use super::paths::{must_exist, path_arg};
use super::ToolResult;

const TEXT_EXT: [&str; 8] = ["txt", "md", "csv", "json", "log", "xml", "html", "rtf"];
const MAX_FILES: usize = 40;
const MAX_TEXT_TOTAL: usize = 400_000;
const MAX_TEXT_PER_FILE: usize = 60_000;
const MAX_INLINE_TOTAL: u64 = 18 * 1024 * 1024;

fn ext_of(path: &std::path::Path) -> String {
    path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}

pub fn read_folder(app: &AppHandle, args: &Value) -> ToolResult {
    let dir = path_arg(app, args, "path")?;
    must_exist(&dir)?;
    let recursive = args.get("recursive").and_then(Value::as_bool).unwrap_or(false);
    let filter = args.get("contains").and_then(Value::as_str).unwrap_or("").to_lowercase();
    let walker = walkdir::WalkDir::new(&dir).max_depth(if recursive { 4 } else { 1 });
    let mut files: Vec<std::path::PathBuf> = walker
        .into_iter()
        .filter_map(Result::ok)
        .filter(|e| e.file_type().is_file())
        .map(|e| e.into_path())
        .filter(|p| filter.is_empty() || p.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase().contains(&filter)))
        .filter(|p| {
            let ext = ext_of(p);
            TEXT_EXT.contains(&ext.as_str()) || ext == "docx" || ext == "pdf"
        })
        .collect();
    files.sort();
    let total_found = files.len();
    files.truncate(MAX_FILES);

    let mut texts = Vec::new();
    let mut parts = Vec::new();
    let mut skipped = Vec::new();
    let mut text_used = 0usize;
    let mut inline_used = 0u64;
    for path in &files {
        let name = path.display().to_string();
        let ext = ext_of(path);
        let Ok(bytes) = std::fs::read(path) else {
            skipped.push(name);
            continue;
        };
        if ext == "pdf" {
            let size = bytes.len() as u64;
            if inline_used + size > MAX_INLINE_TOTAL {
                skipped.push(name);
                continue;
            }
            inline_used += size;
            let data = base64::engine::general_purpose::STANDARD.encode(&bytes);
            texts.push(json!({ "file": name, "content": format!("PDF приложен ниже как документ №{}", parts.len() + 1) }));
            parts.push(json!({ "mime": mime_for(path).unwrap_or("application/pdf"), "data": data }));
            continue;
        }
        let content = if ext == "docx" { docx_text(&bytes).unwrap_or_default() } else { String::from_utf8_lossy(&bytes).into_owned() };
        let room = MAX_TEXT_TOTAL.saturating_sub(text_used).min(MAX_TEXT_PER_FILE);
        if room == 0 {
            skipped.push(name);
            continue;
        }
        let cut: String = content.chars().take(room).collect();
        text_used += cut.len();
        texts.push(json!({ "file": name, "content": cut }));
    }
    Ok(json!({
        "folder": dir.display().to_string(),
        "found": total_found,
        "read": texts.len(),
        "skipped_too_big_or_unreadable": skipped,
        "documents": texts,
        "inline_parts": parts,
    }))
}
