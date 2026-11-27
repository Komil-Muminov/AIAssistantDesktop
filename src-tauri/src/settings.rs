//! Настройки Феномена: API-ключ Gemini и модель.
//! Хранятся в папке конфигурации приложения (%APPDATA%\com.phenomen.app\settings.json),
//! никогда не попадают в репозиторий.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub const DEFAULT_MODEL: &str = "gemini-flash-latest";

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Settings {
    #[serde(default)]
    pub api_key: String,
    #[serde(default)]
    pub model: String,
}

impl Settings {
    /// Ключ из настроек, а если его нет — из переменной окружения GEMINI_API_KEY.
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

/// То, что видит интерфейс: сам ключ наружу не отдаём.
#[derive(Serialize)]
pub struct PublicSettings {
    pub has_key: bool,
    pub model: String,
}

#[tauri::command]
pub fn get_settings(app: AppHandle) -> PublicSettings {
    let s = load(&app);
    PublicSettings {
        has_key: s.effective_key().is_some(),
        model: s.effective_model(),
    }
}

/// `api_key`: None — оставить как есть, Some("") — удалить.
#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    api_key: Option<String>,
    model: Option<String>,
) -> Result<PublicSettings, String> {
    let mut s = load(&app);
    if let Some(k) = api_key {
        s.api_key = k.trim().to_string();
    }
    if let Some(m) = model {
        s.model = m.trim().to_string();
    }
    let json = serde_json::to_string_pretty(&s).map_err(|e| e.to_string())?;
    std::fs::write(settings_path(&app)?, json).map_err(|e| e.to_string())?;
    Ok(get_settings(app))
}
