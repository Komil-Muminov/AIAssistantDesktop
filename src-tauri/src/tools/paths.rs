use serde_json::Value;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub fn arg_str<'a>(args: &'a Value, key: &str) -> Result<&'a str, String> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| format!("не передан параметр «{key}»"))
}

fn expand_env_vars(mut s: String) -> String {
    while let (Some(a), true) = (s.find('%'), s.matches('%').count() >= 2) {
        let Some(b) = s[a + 1..].find('%').map(|i| i + a + 1) else { break };
        match std::env::var(&s[a + 1..b]) {
            Ok(val) => s = format!("{}{}{}", &s[..a], val, &s[b + 1..]),
            Err(_) => break,
        }
    }
    s
}

pub fn resolve_path(app: &AppHandle, raw: &str) -> Result<PathBuf, String> {
    let mut s = raw.trim().trim_matches('"').to_string();
    if let Some(rest) = s.strip_prefix('~') {
        let home = app.path().home_dir().map_err(|e| e.to_string())?;
        s = format!("{}{}", home.display(), rest);
    }
    Ok(PathBuf::from(expand_env_vars(s)))
}

pub fn path_arg(app: &AppHandle, args: &Value, key: &str) -> Result<PathBuf, String> {
    resolve_path(app, arg_str(args, key)?)
}

pub fn known_folders(app: &AppHandle) -> Vec<(&'static str, PathBuf)> {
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

pub fn is_protected(app: &AppHandle, path: &Path) -> bool {
    if path.parent().is_none() || path.components().count() <= 2 {
        return true;
    }
    let canon = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
    known_folders(app)
        .iter()
        .any(|(_, p)| p.canonicalize().map(|c| c == canon).unwrap_or(false))
}

pub fn must_exist(path: &Path) -> Result<(), String> {
    if path.exists() {
        Ok(())
    } else {
        Err(format!("не найдено: {}", path.display()))
    }
}
