use base64::Engine;
use serde_json::{json, Value};
use std::io::{Cursor, Read};
use std::path::Path;
use tauri::AppHandle;

use super::paths::{must_exist, path_arg};
use super::ToolResult;

const MAX_INLINE_BYTES: u64 = 18 * 1024 * 1024;
const MAX_TEXT_CHARS: usize = 200_000;
const ENTITIES: [(&str, &str); 5] = [("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\""), ("&apos;", "'"), ("&amp;", "&")];

pub(super) fn mime_for(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_string_lossy().to_lowercase();
    match ext.as_str() {
        "pdf" => Some("application/pdf"),
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "webp" => Some("image/webp"),
        _ => None,
    }
}

fn strip_xml(xml: &str) -> String {
    let marked = xml.replace("</w:p>", "\n").replace("<w:tab/>", "\t").replace("<w:br/>", "\n");
    let mut out = String::with_capacity(marked.len() / 4);
    let mut in_tag = false;
    for ch in marked.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            c if !in_tag => out.push(c),
            _ => {}
        }
    }
    ENTITIES.iter().fold(out, |s, (from, to)| s.replace(from, to))
}

pub(super) fn docx_text(bytes: &[u8]) -> Result<String, String> {
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|_| "файл повреждён или это не .docx")?;
    let mut xml = String::new();
    archive
        .by_name("word/document.xml")
        .map_err(|_| "в документе нет текста")?
        .read_to_string(&mut xml)
        .map_err(|e| e.to_string())?;
    Ok(strip_xml(&xml).chars().take(MAX_TEXT_CHARS).collect())
}

pub fn read_document(app: &AppHandle, args: &Value) -> ToolResult {
    let path = path_arg(app, args, "path")?;
    must_exist(&path)?;
    let size = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if size > MAX_INLINE_BYTES {
        return Err("файл больше 18 МБ — слишком большой".into());
    }
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    let name = path.display().to_string();
    if path.extension().is_some_and(|e| e.eq_ignore_ascii_case("docx")) {
        return Ok(json!({ "path": name, "content": docx_text(&bytes)? }));
    }
    let mime = mime_for(&path).ok_or("поддерживаются PDF, DOCX и картинки; для текста используй read_text_file")?;
    let data = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(json!({ "path": name, "inline_base64": data, "inline_mime": mime }))
}
