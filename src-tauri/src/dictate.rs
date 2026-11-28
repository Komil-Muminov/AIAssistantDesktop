use serde_json::{json, Value};
use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::gemini::client_for;
use crate::settings;

const PROMPT: &str = "Распознай речь в аудио и верни только её текст с правильной пунктуацией и заглавными буквами. Без кавычек, пояснений и перевода. Если речи нет — верни пустую строку.";
const MODELS: [&str; 2] = ["gemini-flash-lite-latest", "gemini-flash-latest"];
const RESTORE_CLIPBOARD_MS: u64 = 600;
const TIMEOUT_SECS: u64 = 25;

async fn transcribe_with(client: &reqwest::Client, key: &str, model: &str, audio: &str) -> Result<String, String> {
    let body = json!({
        "contents": [{ "parts": [{ "inlineData": { "mimeType": "audio/wav", "data": audio } }, { "text": PROMPT }] }],
        "generationConfig": { "temperature": 0 }
    });
    let url = format!("https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent");
    let resp = client
        .post(url)
        .header("x-goog-api-key", key)
        .json(&body)
        .timeout(std::time::Duration::from_secs(TIMEOUT_SECS))
        .send()
        .await
        .map_err(|e| format!("Нет связи с Gemini: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Gemini ответил {}", resp.status()));
    }
    let val: Value = resp.json().await.map_err(|e| e.to_string())?;
    let parts = val["candidates"][0]["content"]["parts"].as_array().cloned().unwrap_or_default();
    Ok(parts.iter().filter_map(|p| p["text"].as_str()).collect::<String>().trim().to_string())
}

#[tauri::command]
pub async fn transcribe_audio(app: AppHandle, audio: String) -> Result<String, String> {
    let s = settings::load(&app);
    let key = s.effective_key().ok_or("Нет API-ключа")?;
    let client = client_for(&s.proxy)?;
    let mut last = String::new();
    for model in MODELS {
        match transcribe_with(&client, &key, model, &audio).await {
            Ok(text) => return Ok(text),
            Err(e) => last = e,
        }
    }
    Err(last)
}

#[cfg(windows)]
fn press_paste() {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{keybd_event, KEYEVENTF_KEYUP, VK_CONTROL, VK_SHIFT};
    const VK_V: u8 = 0x56;
    unsafe {
        keybd_event(VK_SHIFT as u8, 0, KEYEVENTF_KEYUP, 0);
        keybd_event(VK_CONTROL as u8, 0, 0, 0);
        keybd_event(VK_V, 0, 0, 0);
        keybd_event(VK_V, 0, KEYEVENTF_KEYUP, 0);
        keybd_event(VK_CONTROL as u8, 0, KEYEVENTF_KEYUP, 0);
    }
}

#[cfg(not(windows))]
fn press_paste() {}

#[tauri::command]
pub fn paste_text(app: AppHandle, text: String) -> Result<(), String> {
    let previous = app.clipboard().read_text().ok();
    app.clipboard().write_text(text).map_err(|e| e.to_string())?;
    press_paste();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(RESTORE_CLIPBOARD_MS));
        if let Some(old) = previous {
            let _ = app.clipboard().write_text(old);
        }
    });
    Ok(())
}
