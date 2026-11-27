//! Действия, которые Gemini может вызывать через function calling.
//! Опасные действия (перемещение, удаление, запись) подтверждает пользователь
//! в интерфейсе ДО того, как вызов дойдёт сюда.

use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_opener::OpenerExt;

const MAX_READ_BYTES: usize = 200 * 1024;
const MAX_LIST: usize = 200;

type ToolResult = Result<Value, String>;

fn arg_str<'a>(args: &'a Value, key: &str) -> Result<&'a str, String> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| format!("не передан параметр «{key}»"))
}

/// Раскрывает «~» и переменные вроде %USERPROFILE%.
fn resolve_path(app: &AppHandle, raw: &str) -> Result<PathBuf, String> {
    let mut s = raw.trim().trim_matches('"').to_string();
    if let Some(rest) = s.strip_prefix('~') {
        let home = app.path().home_dir().map_err(|e| e.to_string())?;
        s = format!("{}{}", home.display(), rest);
    }
    // %VAR%
    while let (Some(a), true) = (s.find('%'), s.matches('%').count() >= 2) {
        let Some(b) = s[a + 1..].find('%').map(|i| i + a + 1) else { break };
        let var = &s[a + 1..b];
        match std::env::var(var) {
            Ok(val) => s = format!("{}{}{}", &s[..a], val, &s[b + 1..]),
            Err(_) => break,
        }
    }
    Ok(PathBuf::from(s))
}

fn known_folders(app: &AppHandle) -> Vec<(&'static str, PathBuf)> {
    let p = app.path();
    [
        ("home", p.home_dir()),
        ("desktop", p.desktop_dir()),
        ("documents", p.document_dir()),
        ("downloads", p.download_dir()),
        ("pictures", p.picture_dir()),
        ("music", p.audio_dir()),
        ("videos", p.video_dir()),
    ]
    .into_iter()
    .filter_map(|(n, r)| r.ok().map(|path| (n, path)))
    .collect()
}

/// Сведения о компьютере для системного промпта.
#[tauri::command]
pub fn system_info(app: AppHandle) -> Value {
    let folders: serde_json::Map<String, Value> = known_folders(&app)
        .into_iter()
        .map(|(n, p)| (n.to_string(), json!(p.display().to_string())))
        .collect();
    json!({ "os": std::env::consts::OS, "folders": folders })
}

#[tauri::command]
pub async fn run_tool(app: AppHandle, name: String, args: Value) -> Result<Value, String> {
    let app2 = app.clone();
    // Файловые операции блокирующие — уводим их с асинхронного потока.
    tauri::async_runtime::spawn_blocking(move || dispatch(&app2, &name, &args))
        .await
        .map_err(|e| e.to_string())?
}

fn dispatch(app: &AppHandle, name: &str, args: &Value) -> ToolResult {
    match name {
        "search_files" => search_files(app, args),
        "list_directory" => list_directory(app, args),
        "read_text_file" => read_text_file(app, args),
        "open_path" => open_path(app, args),
        "open_url" => open_url(app, args),
        "launch_app" => launch_app(args),
        "read_clipboard" => read_clipboard(app),
        "write_clipboard" => write_clipboard(app, args),
        "create_folder" => create_folder(app, args),
        "move_path" => move_path(app, args),
        "delete_to_trash" => delete_to_trash(app, args),
        "write_text_file" => write_text_file(app, args),
        other => Err(format!("неизвестное действие «{other}»")),
    }
}

// ---------- поиск и чтение ----------

fn skip_dir(name: &str) -> bool {
    name.starts_with('.')
        || name.starts_with('$')
        || matches!(
            name,
            "node_modules" | "AppData" | "target" | "__pycache__" | "venv" | ".venv"
        )
}

fn search_files(app: &AppHandle, args: &Value) -> ToolResult {
    let query = arg_str(args, "query")?.to_lowercase();
    let ext = args
        .get("extension")
        .and_then(Value::as_str)
        .map(|e| e.trim().trim_start_matches('.').to_lowercase())
        .filter(|e| !e.is_empty());
    let limit = args
        .get("max_results")
        .and_then(Value::as_u64)
        .unwrap_or(30)
        .clamp(1, 100) as usize;

    let roots: Vec<PathBuf> = match args.get("directory").and_then(Value::as_str) {
        Some(d) if !d.trim().is_empty() => vec![resolve_path(app, d)?],
        _ => known_folders(app)
            .into_iter()
            .filter(|(n, _)| *n != "home")
            .map(|(_, p)| p)
            .collect(),
    };

    let words: Vec<&str> = query.split_whitespace().collect();
    let deadline = Instant::now() + Duration::from_secs(6);
    let mut found = Vec::new();
    let mut timed_out = false;

    'roots: for root in &roots {
        let walker = walkdir::WalkDir::new(root)
            .max_depth(10)
            .into_iter()
            .filter_entry(|e| {
                e.depth() == 0 || !(e.file_type().is_dir() && skip_dir(&e.file_name().to_string_lossy()))
            });
        for entry in walker.flatten() {
            if Instant::now() > deadline {
                timed_out = true;
                break 'roots;
            }
            if entry.depth() == 0 {
                continue;
            }
            let fname = entry.file_name().to_string_lossy().to_lowercase();
            if !words.iter().all(|w| fname.contains(w)) {
                continue;
            }
            if let Some(ext) = &ext {
                let ok = entry
                    .path()
                    .extension()
                    .map(|e| e.to_string_lossy().to_lowercase() == *ext)
                    .unwrap_or(false);
                if !ok {
                    continue;
                }
            }
            let meta = entry.metadata().ok();
            found.push(json!({
                "path": entry.path().display().to_string(),
                "is_dir": entry.file_type().is_dir(),
                "size_bytes": meta.as_ref().filter(|m| m.is_file()).map(|m| m.len()),
            }));
            if found.len() >= limit {
                break 'roots;
            }
        }
    }
    Ok(json!({ "results": found, "count": found.len(), "search_stopped_by_timeout": timed_out }))
}

fn list_directory(app: &AppHandle, args: &Value) -> ToolResult {
    let dir = resolve_path(app, arg_str(args, "path")?)?;
    let mut items = Vec::new();
    let rd = std::fs::read_dir(&dir).map_err(|e| format!("не открыть {}: {e}", dir.display()))?;
    let mut total = 0;
    for entry in rd.flatten() {
        total += 1;
        if items.len() >= MAX_LIST {
            continue;
        }
        let meta = entry.metadata().ok();
        items.push(json!({
            "name": entry.file_name().to_string_lossy(),
            "is_dir": meta.as_ref().map(|m| m.is_dir()).unwrap_or(false),
            "size_bytes": meta.as_ref().filter(|m| m.is_file()).map(|m| m.len()),
        }));
    }
    Ok(json!({ "path": dir.display().to_string(), "items": items, "total": total }))
}

fn read_text_file(app: &AppHandle, args: &Value) -> ToolResult {
    let path = resolve_path(app, arg_str(args, "path")?)?;
    let bytes = std::fs::read(&path).map_err(|e| format!("не прочитать {}: {e}", path.display()))?;
    let truncated = bytes.len() > MAX_READ_BYTES;
    let slice = &bytes[..bytes.len().min(MAX_READ_BYTES)];
    if slice.iter().take(4096).filter(|b| **b == 0).count() > 0 {
        return Err("это не текстовый файл (бинарные данные)".into());
    }
    Ok(json!({
        "path": path.display().to_string(),
        "content": String::from_utf8_lossy(slice),
        "truncated": truncated,
    }))
}

// ---------- открытие ----------

fn open_path(app: &AppHandle, args: &Value) -> ToolResult {
    let path = resolve_path(app, arg_str(args, "path")?)?;
    if !path.exists() {
        return Err(format!("не найдено: {}", path.display()));
    }
    app.opener()
        .open_path(path.display().to_string(), None::<&str>)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "opened": path.display().to_string() }))
}

fn open_url(app: &AppHandle, args: &Value) -> ToolResult {
    let mut url = arg_str(args, "url")?.to_string();
    if !url.starts_with("http://") && !url.starts_with("https://") {
        url = format!("https://{url}");
    }
    app.opener().open_url(&url, None::<&str>).map_err(|e| e.to_string())?;
    Ok(json!({ "opened": url }))
}

fn launch_app(args: &Value) -> ToolResult {
    let name = arg_str(args, "name")?;
    if name.contains(['&', '|', '<', '>', '^', '\n']) {
        return Err("недопустимые символы в имени программы".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", name])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        std::process::Command::new(name).spawn().map_err(|e| e.to_string())?;
    }
    Ok(json!({ "launched": name }))
}

// ---------- буфер обмена ----------

fn read_clipboard(app: &AppHandle) -> ToolResult {
    let text = app.clipboard().read_text().map_err(|e| format!("буфер пуст или не текст: {e}"))?;
    Ok(json!({ "text": text }))
}

fn write_clipboard(app: &AppHandle, args: &Value) -> ToolResult {
    let text = args.get("text").and_then(Value::as_str).unwrap_or_default();
    app.clipboard().write_text(text.to_string()).map_err(|e| e.to_string())?;
    Ok(json!({ "copied_chars": text.chars().count() }))
}

// ---------- изменения (требуют подтверждения в интерфейсе) ----------

fn create_folder(app: &AppHandle, args: &Value) -> ToolResult {
    let path = resolve_path(app, arg_str(args, "path")?)?;
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    Ok(json!({ "created": path.display().to_string() }))
}

fn move_path(app: &AppHandle, args: &Value) -> ToolResult {
    let from = resolve_path(app, arg_str(args, "from")?)?;
    let mut to = resolve_path(app, arg_str(args, "to")?)?;
    if !from.exists() {
        return Err(format!("не найдено: {}", from.display()));
    }
    // Если цель — существующая папка, кладём внутрь неё.
    if to.is_dir() {
        if let Some(n) = from.file_name() {
            to = to.join(n);
        }
    }
    if to.exists() {
        return Err(format!("уже существует: {} — не перезаписываю", to.display()));
    }
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    if std::fs::rename(&from, &to).is_err() {
        // Другой диск: копируем и удаляем (только для файлов).
        if from.is_file() {
            std::fs::copy(&from, &to).map_err(|e| e.to_string())?;
            std::fs::remove_file(&from).map_err(|e| e.to_string())?;
        } else {
            return Err("не удалось переместить папку (возможно, другой диск)".into());
        }
    }
    Ok(json!({ "from": from.display().to_string(), "to": to.display().to_string() }))
}

fn delete_to_trash(app: &AppHandle, args: &Value) -> ToolResult {
    let path = resolve_path(app, arg_str(args, "path")?)?;
    if !path.exists() {
        return Err(format!("не найдено: {}", path.display()));
    }
    if is_protected(app, &path) {
        return Err("эту папку удалять нельзя".into());
    }
    trash::delete(&path).map_err(|e| e.to_string())?;
    Ok(json!({ "moved_to_recycle_bin": path.display().to_string() }))
}

fn write_text_file(app: &AppHandle, args: &Value) -> ToolResult {
    let path = resolve_path(app, arg_str(args, "path")?)?;
    let content = args.get("content").and_then(Value::as_str).unwrap_or_default();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(json!({ "written": path.display().to_string(), "bytes": content.len() }))
}

/// Корни дисков и стандартные папки целиком не трогаем.
fn is_protected(app: &AppHandle, path: &Path) -> bool {
    if path.parent().is_none() || path.components().count() <= 2 {
        return true;
    }
    let canon = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
    known_folders(app).iter().any(|(_, p)| {
        p.canonicalize().map(|c| c == canon).unwrap_or(false)
    })
}
