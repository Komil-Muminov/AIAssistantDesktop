//! Запрос к Gemini API. Ключ подставляется здесь, в Rust,
//! поэтому он никогда не попадает в код интерфейса.

use serde_json::Value;
use std::sync::OnceLock;
use tauri::AppHandle;

use crate::settings;

fn client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(90))
            .build()
            .expect("http client")
    })
}

/// Принимает тело запроса generateContent (contents, tools, systemInstruction…)
/// и возвращает ответ Gemini как есть.
#[tauri::command]
pub async fn gemini_generate(app: AppHandle, body: Value) -> Result<Value, String> {
    let s = settings::load(&app);
    let key = s
        .effective_key()
        .ok_or("Не задан API-ключ Gemini. Открой настройки (⚙) и вставь ключ из Google AI Studio.")?;
    let model = s.effective_model();
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    );

    let resp = client()
        .post(url)
        .header("x-goog-api-key", key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Нет связи с Gemini: {e}"))?;

    let status = resp.status();
    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("Непонятный ответ Gemini ({status}): {e}"))?;

    if !status.is_success() {
        let msg = json["error"]["message"]
            .as_str()
            .unwrap_or("неизвестная ошибка");
        return Err(match status.as_u16() {
            400 if msg.contains("API key") => format!("Ключ не подходит: {msg}"),
            403 => format!("Доступ запрещён (проверь ключ): {msg}"),
            404 => format!("Модель «{model}» не найдена. Поменяй её в настройках. ({msg})"),
            429 => format!("Лимит запросов исчерпан, подожди немного. ({msg})"),
            _ => format!("Ошибка Gemini {status}: {msg}"),
        });
    }
    Ok(json)
}
