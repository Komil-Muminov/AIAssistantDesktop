use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub const DEFAULT_MODEL: &str = "gemini-flash-lite-latest";

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Settings {
    #[serde(default)]
    pub api_key: String,
    #[serde(default)]
    pub model: String,
    #[serde(default)]
    pub proxy: String,
}

impl Settings {
    pub fn effective_key(&self) -> Option<String> {
        let key = self.api_key.trim();
        if !key.is_empty() {
            return Some(key.to_string());
        }
        std::env::var("GEMINI_API_KEY")
            .ok()
            .map(|k| k.trim().to_string())
            .filter(|k| !k.is_empty())
    }

    pub fn effective_model(&self) -> String {
        let m = self.model.trim();
        if m.is_empty() {
            DEFAULT_MODEL.to_string()
        } else {
            m.to_string()
        }
    }
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("settings.json"))
}

pub fn load(app: &AppHandle) -> Settings {
    settings_path(app)
        .ok()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

#[derive(Serialize)]
pub struct PublicSettings {
    pub has_key: bool,
    pub model: String,
    pub proxy: String,
}

#[tauri::command]
pub fn get_settings(app: AppHandle) -> PublicSettings {
    let s = load(&app);
    PublicSettings {
        has_key: s.effective_key().is_some(),
        model: s.effective_model(),
        proxy: s.proxy.trim().to_string(),
    }
}

#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    api_key: Option<String>,
    model: Option<String>,
    proxy: Option<String>,
) -> Result<PublicSettings, String> {
    let mut s = load(&app);
    if let Some(k) = api_key {
        s.api_key = k.trim().to_string();
    }
    if let Some(m) = model {
        s.model = m.trim().to_string();
    }
    if let Some(p) = proxy {
        s.proxy = p.trim().to_string();
    }
    let json = serde_json::to_string_pretty(&s).map_err(|e| e.to_string())?;
    std::fs::write(settings_path(&app)?, json).map_err(|e| e.to_string())?;
    Ok(get_settings(app))
}

#[cfg(target_os = "windows")]
fn run_reg(args: &[&str]) -> std::io::Result<std::process::Output> {
    use std::os::windows::process::CommandExt;
    std::process::Command::new("reg")
        .args(args)
        .creation_flags(0x0800_0000)
        .output()
}

#[tauri::command]
pub fn get_autostart() -> bool {
    #[cfg(target_os = "windows")]
    {
        return run_reg(&[
            "query",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
            "/v",
            "Phenomen",
        ])
        .map(|o| o.status.success())
        .unwrap_or(false);
    }
    #[cfg(not(target_os = "windows"))]
    false
}

#[tauri::command]
pub fn set_autostart(enabled: bool) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        const KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let val = format!("\"{}\"", exe.display());
            let out = run_reg(&["add", KEY, "/v", "Phenomen", "/t", "REG_SZ", "/d", &val, "/f"])
                .map_err(|e| e.to_string())?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            return Ok(true);
        }
        let _ = run_reg(&["delete", KEY, "/v", "Phenomen", "/f"]);
        return Ok(false);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = enabled;
        Err("Автозапуск поддерживается только на Windows".into())
    }
}
