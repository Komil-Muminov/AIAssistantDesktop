use std::path::{Path, PathBuf};

use serde_json::{json, Value};
use tauri::AppHandle;

use super::paths::{arg_str, is_protected, must_exist, path_arg};
use super::ToolResult;

const MAX_ITEMS: usize = 500;
const OUT_DIR: &str = "Феномен — обработано";
const IMAGE_EXT: [&str; 4] = ["jpg", "jpeg", "png", "webp"];

fn ext_of(path: &Path) -> String {
    path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}

fn list_files(dir: &Path, only_ext: &str) -> Vec<PathBuf> {
    let wanted: Vec<String> = only_ext.split(',').map(|e| e.trim().trim_start_matches('.').to_lowercase()).filter(|e| !e.is_empty()).collect();
    let mut files: Vec<PathBuf> = std::fs::read_dir(dir)
        .map(|rd| rd.filter_map(Result::ok).map(|e| e.path()).filter(|p| p.is_file()).collect())
        .unwrap_or_default();
    files.retain(|p| wanted.is_empty() || wanted.contains(&ext_of(p)));
    files.sort();
    files.truncate(MAX_ITEMS);
    files
}

fn new_name(path: &Path, mode: &str, value: &str, find: &str, index: usize, width: usize) -> Option<String> {
    let stem = path.file_stem()?.to_string_lossy().to_string();
    let ext = path.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    let stem = match mode {
        "prefix" => format!("{value}{stem}"),
        "suffix" => format!("{stem}{value}"),
        "replace" if !find.is_empty() => stem.replace(find, value),
        "numbered" => format!("{value}{:0width$}", index + 1),
        "lowercase" => stem.to_lowercase(),
        _ => return None,
    };
    Some(format!("{stem}{ext}"))
}

pub fn batch_rename(app: &AppHandle, args: &Value) -> ToolResult {
    let dir = path_arg(app, args, "path")?;
    must_exist(&dir)?;
    if is_protected(app, &dir) {
        return Err("эта папка системная — переименование запрещено".into());
    }
    let mode = arg_str(args, "mode")?;
    let value = args.get("value").and_then(Value::as_str).unwrap_or("");
    let find = args.get("find").and_then(Value::as_str).unwrap_or("");
    let apply = args.get("apply").and_then(Value::as_bool).unwrap_or(false);
    let files = list_files(&dir, args.get("extensions").and_then(Value::as_str).unwrap_or(""));
    let width = files.len().to_string().len().max(2);
    let mut plan = Vec::new();
    for (i, path) in files.iter().enumerate() {
        let Some(name) = new_name(path, mode, value, find, i, width) else { continue };
        let target = path.with_file_name(&name);
        if target != *path {
            plan.push((path.clone(), target));
        }
    }
    let preview: Vec<Value> = plan
        .iter()
        .take(30)
        .map(|(from, to)| json!({ "from": from.file_name().map(|n| n.to_string_lossy().to_string()), "to": to.file_name().map(|n| n.to_string_lossy().to_string()) }))
        .collect();
    if !apply {
        return Ok(json!({ "preview": preview, "total": plan.len(), "note": "это предпросмотр; чтобы применить, вызови ещё раз с apply=true" }));
    }
    let mut done = 0;
    let mut errors = Vec::new();
    for (from, to) in &plan {
        if to.exists() {
            errors.push(format!("уже есть {}", to.display()));
            continue;
        }
        match std::fs::rename(from, to) {
            Ok(()) => done += 1,
            Err(e) => errors.push(format!("{}: {e}", from.display())),
        }
    }
    Ok(json!({ "renamed": done, "errors": errors }))
}

pub fn process_images(app: &AppHandle, args: &Value) -> ToolResult {
    let dir = path_arg(app, args, "path")?;
    must_exist(&dir)?;
    let format = args.get("format").and_then(Value::as_str).unwrap_or("jpg").to_lowercase();
    let max_side = args.get("max_side").and_then(Value::as_u64).unwrap_or(0) as u32;
    let quality = args.get("quality").and_then(Value::as_u64).unwrap_or(82).clamp(30, 100) as u8;
    let out_dir = dir.join(OUT_DIR);
    std::fs::create_dir_all(&out_dir).map_err(|e| e.to_string())?;
    let mut done = 0;
    let mut errors = Vec::new();
    for path in list_files(&dir, &IMAGE_EXT.join(",")) {
        let result = (|| -> Result<(), String> {
            let mut img = image::open(&path).map_err(|e| e.to_string())?;
            if max_side > 0 && (img.width() > max_side || img.height() > max_side) {
                img = img.resize(max_side, max_side, image::imageops::FilterType::Lanczos3);
            }
            let stem = path.file_stem().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            let target = out_dir.join(format!("{stem}.{}", if format == "jpeg" { "jpg" } else { &format }));
            let mut file = std::io::BufWriter::new(std::fs::File::create(&target).map_err(|e| e.to_string())?);
            match format.as_str() {
                "jpg" | "jpeg" => image::codecs::jpeg::JpegEncoder::new_with_quality(&mut file, quality)
                    .encode_image(&img.to_rgb8())
                    .map_err(|e| e.to_string()),
                "png" => img.write_to(&mut file, image::ImageFormat::Png).map_err(|e| e.to_string()),
                "webp" => img.to_rgba8().write_to(&mut file, image::ImageFormat::WebP).map_err(|e| e.to_string()),
                other => Err(format!("формат {other} не поддерживается (jpg, png, webp)")),
            }
        })();
        match result {
            Ok(()) => done += 1,
            Err(e) => errors.push(format!("{}: {e}", path.display())),
        }
    }
    Ok(json!({ "processed": done, "saved_to": out_dir.display().to_string(), "errors": errors }))
}
