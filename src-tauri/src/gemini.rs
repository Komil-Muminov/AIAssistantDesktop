use futures_util::{
    future::{select, Either},
    StreamExt,
};
use serde_json::{json, Value};
use std::pin::pin;
use std::sync::{
    atomic::{AtomicU64, Ordering},
    Mutex, OnceLock,
};
use tauri::{ipc::Channel, AppHandle};
use tokio::sync::Notify;

use crate::settings;

static CANCEL_EPOCH: AtomicU64 = AtomicU64::new(0);
static CANCEL_NOTIFY: OnceLock<Notify> = OnceLock::new();

fn cancel_notify() -> &'static Notify {
    CANCEL_NOTIFY.get_or_init(Notify::new)
}

#[tauri::command]
pub fn gemini_cancel() {
    CANCEL_EPOCH.fetch_add(1, Ordering::SeqCst);
    cancel_notify().notify_waiters();
}

fn is_cancelled(epoch: u64) -> bool {
    CANCEL_EPOCH.load(Ordering::SeqCst) != epoch
}

const CANCELLED_MSG: &str = "Запрос остановлен.";

pub fn client_for(proxy: &str) -> Result<reqwest::Client, String> {
    static CACHE: OnceLock<Mutex<Option<(String, reqwest::Client)>>> = OnceLock::new();
    let key = proxy.trim().to_string();
    let cache = CACHE.get_or_init(|| Mutex::new(None));
    let mut guard = cache.lock().map_err(|_| "client lock poisoned".to_string())?;
    if let Some((cached_proxy, client)) = guard.as_ref() {
        if cached_proxy == &key {
            return Ok(client.clone());
        }
    }
    let mut builder = reqwest::Client::builder().timeout(std::time::Duration::from_secs(90));
    if !key.is_empty() {
        let p = reqwest::Proxy::all(&key).map_err(|e| format!("Неверный адрес прокси: {e}"))?;
        builder = builder.proxy(p);
    }
    let client = builder.build().map_err(|e| format!("HTTP client error: {e}"))?;
    *guard = Some((key, client.clone()));
    Ok(client)
}

const MODELS_URL: &str = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1";

#[tauri::command]
pub async fn verify_key(app: AppHandle, key: String) -> Result<(), String> {
    let s = settings::load(&app);
    let resp = client_for(&s.proxy)?
        .get(MODELS_URL)
        .header("x-goog-api-key", key.trim())
        .send()
        .await
        .map_err(|e| format!("Нет связи с Google: {e}"))?;
    match resp.status().as_u16() {
        200 => Ok(()),
        400 | 401 | 403 => Err("Ключ не подходит. Проверь, что скопировал его целиком.".into()),
        code => Err(format!("Google ответил ошибкой {code}. Попробуй ещё раз.")),
    }
}

fn parse_retry_secs(headers: &reqwest::header::HeaderMap, body: &str) -> Option<u64> {
    if let Some(val) = headers.get("retry-after").and_then(|v| v.to_str().ok()) {
        if let Ok(secs) = val.trim().parse::<f64>() {
            if secs > 0.0 {
                return Some(secs.ceil() as u64);
            }
        }
    }
    let json: Value = serde_json::from_str(body).ok()?;
    let details = json[0]["error"]["details"]
        .as_array()
        .or_else(|| json["error"]["details"].as_array())?;
    for d in details {
        if let Some(delay) = d["retryDelay"].as_str() {
            if let Some(num) = delay.trim().strip_suffix('s') {
                if let Ok(secs) = num.parse::<f64>() {
                    if secs > 0.0 {
                        return Some(secs.ceil() as u64);
                    }
                }
            }
        }
    }
    None
}

fn error_text(
    status: reqwest::StatusCode,
    body: &str,
    model: &str,
    retry_secs: Option<u64>,
) -> String {
    let json: Value = serde_json::from_str(body).unwrap_or_default();
    let msg = json[0]["error"]["message"]
        .as_str()
        .or(json["error"]["message"].as_str())
        .unwrap_or("неизвестная ошибка");
    match status.as_u16() {
        400 if msg.contains("API key") => format!("Ключ не подходит: {msg}"),
        403 => format!("Доступ запрещён (проверь ключ): {msg}"),
        404 => format!("Модель «{model}» не найдена. Поменяй её в настройках. ({msg})"),
        429 => match retry_secs {
            Some(secs) => format!(
                "Лимит запросов исчерпан (модель {model}). Подожди {secs} сек. и попробуй снова."
            ),
            None => format!(
                "Лимит запросов исчерпан (модель {model}). Подожди немного или проверь квоту в Google AI Studio."
            ),
        },
        500 | 503 => "Серверы Gemini сейчас перегружены — я повторил запрос несколько раз, не помогло. Попробуй через минуту.".to_string(),
        _ => format!("Ошибка Gemini {status}: {msg}"),
    }
}

fn emit_events(buffer: &mut String, channel: &Channel<Value>) {
    while let Some(pos) = buffer.find("\n\n") {
        let event: String = buffer.drain(..pos + 2).collect();
        for data in event.lines().filter_map(|l| l.strip_prefix("data:")) {
            if let Ok(json) = serde_json::from_str::<Value>(data.trim()) {
                let _ = channel.send(json);
            }
        }
    }
}

const PRIMARY_MODEL: &str = "gemini-flash-latest";
const LITE_MODEL: &str = "gemini-flash-lite-latest";

fn fallback_for(model: &str) -> &'static str {
    if model == LITE_MODEL { PRIMARY_MODEL } else { LITE_MODEL }
}

const FIRST_REPLY_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(12);
const NEXT_REPLY_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(45);
const SLOW_MSG: &str = "Gemini слишком долго не отвечает. Попробуй ещё раз через минуту.";
const BUSY_COOLDOWN: std::time::Duration = std::time::Duration::from_secs(300);
static BUSY_MODEL: std::sync::Mutex<Option<(String, std::time::Instant)>> = std::sync::Mutex::new(None);

fn is_busy(model: &str) -> bool {
    BUSY_MODEL
        .lock()
        .map(|g| matches!(&*g, Some((m, until)) if m == model && std::time::Instant::now() < *until))
        .unwrap_or(false)
}

fn set_busy(model: &str, busy: bool) {
    if let Ok(mut g) = BUSY_MODEL.lock() {
        if busy {
            *g = Some((model.to_string(), std::time::Instant::now() + BUSY_COOLDOWN));
        } else if matches!(&*g, Some((m, _)) if m == model) {
            *g = None;
        }
    }
}
const RETRY_DELAYS_MS: [u64; 3] = [800, 2000, 4000];
const NET_RETRY_DELAYS_MS: [u64; 2] = [500, 1500];
const BUSY_STATUSES: [u16; 2] = [500, 503];
const MAX_RATE_LIMIT_WAIT_SECS: u64 = 25;

async fn send_once(client: &reqwest::Client, key: &str, model: &str, body: &Value) -> Result<reqwest::Response, String> {
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse"
    );
    client
        .post(url)
        .header("x-goog-api-key", key)
        .json(body)
        .send()
        .await
        .map_err(|e| format!("Нет связи с Gemini: {e}"))
}

async fn race_cancel<T, F: std::future::Future<Output = T>>(fut: F, epoch: u64) -> Result<T, String> {
    if is_cancelled(epoch) {
        return Err(CANCELLED_MSG.into());
    }
    match select(pin!(fut), pin!(cancel_notify().notified())).await {
        Either::Left((val, _)) => Ok(val),
        Either::Right(_) => Err(CANCELLED_MSG.into()),
    }
}

async fn send_with_retry(
    client: &reqwest::Client,
    key: &str,
    model: &str,
    body: &Value,
    on_chunk: &Channel<Value>,
    epoch: u64,
) -> Result<reqwest::Response, String> {
    let fallback = fallback_for(model);
    let models = if is_busy(model) { [fallback, model] } else { [model, fallback] };
    let mut last_error = String::new();
    let mut waited_rate_limit = false;

    for (i, current) in models.iter().enumerate() {
        if i > 0 {
            let _ = on_chunk.send(json!({ "status": format!("Переключаюсь на {current}…") }));
        }
        let delays = if i == 0 { &RETRY_DELAYS_MS[..1] } else { &RETRY_DELAYS_MS[..2] };
        let mut idx = 0;
        let mut net_idx = 0;
        loop {
            let wait = if i == 0 { FIRST_REPLY_TIMEOUT } else { NEXT_REPLY_TIMEOUT };
            let sent = race_cancel(tokio::time::timeout(wait, send_once(client, key, current, body)), epoch).await?;
            let Ok(sent) = sent else {
                if i == 0 {
                    set_busy(current, true);
                    last_error = SLOW_MSG.into();
                    break;
                }
                return Err(SLOW_MSG.into());
            };
            let resp = match sent {
                Ok(r) => r,
                Err(err) => {
                    if net_idx < NET_RETRY_DELAYS_MS.len() {
                        let _ = on_chunk.send(json!({ "status": "Проблема со связью, повторяю…" }));
                        race_cancel(
                            tokio::time::sleep(std::time::Duration::from_millis(NET_RETRY_DELAYS_MS[net_idx])),
                            epoch,
                        )
                        .await?;
                        net_idx += 1;
                        continue;
                    }
                    if i == 0 {
                        set_busy(current, true);
                        last_error = err;
                        break;
                    }
                    return Err(err);
                }
            };
            let status = resp.status();
            if status.is_success() {
                set_busy(current, false);
                let _ = on_chunk.send(json!({ "model": current }));
                return Ok(resp);
            }
            let headers = resp.headers().clone();
            let text = resp.text().await.unwrap_or_default();
            let retry_secs = parse_retry_secs(&headers, &text);
            last_error = error_text(status, &text, current, retry_secs);

            if status.as_u16() == 429 {
                let has_fallback = i == 0;
                if let Some(secs) = retry_secs {
                    if !waited_rate_limit && (!has_fallback || secs <= 5) && secs <= MAX_RATE_LIMIT_WAIT_SECS {
                        waited_rate_limit = true;
                        let _ = on_chunk.send(json!({ "status": format!("Лимит запросов ({current}), жду {secs} сек…") }));
                        race_cancel(
                            tokio::time::sleep(std::time::Duration::from_secs(secs) + std::time::Duration::from_millis(300)),
                            epoch,
                        )
                        .await?;
                        continue;
                    }
                }
                if has_fallback {
                    set_busy(current, true);
                    break;
                }
                return Err(last_error);
            }

            if !BUSY_STATUSES.contains(&status.as_u16()) {
                return Err(last_error);
            }
            if idx < delays.len() {
                let _ = on_chunk.send(json!({ "status": format!("Сервер Gemini перегружен, повторяю ({})…", idx + 1) }));
                race_cancel(tokio::time::sleep(std::time::Duration::from_millis(delays[idx])), epoch).await?;
                idx += 1;
            } else {
                set_busy(current, true);
                break;
            }
        }
    }
    Err(last_error)
}

#[tauri::command]
pub async fn gemini_stream(app: AppHandle, body: Value, on_chunk: Channel<Value>) -> Result<(), String> {
    let epoch = CANCEL_EPOCH.load(Ordering::SeqCst);
    let s = settings::load(&app);
    let key = s
        .effective_key()
        .ok_or("Не задан API-ключ Gemini. Открой настройки (⚙) и вставь ключ из Google AI Studio.")?;
    let client = client_for(&s.proxy)?;
    let resp = send_with_retry(&client, &key, &s.effective_model(), &body, &on_chunk, epoch).await?;
    let mut stream = resp.bytes_stream();
    let mut buffer = String::new();
    while let Some(chunk) = race_cancel(stream.next(), epoch).await? {
        let bytes = chunk.map_err(|e| format!("Связь с Gemini прервалась: {e}"))?;
        buffer.push_str(&String::from_utf8_lossy(&bytes).replace("\r\n", "\n"));
        emit_events(&mut buffer, &on_chunk);
    }
    buffer.push_str("\n\n");
    emit_events(&mut buffer, &on_chunk);
    Ok(())
}

#[derive(serde::Serialize)]
pub struct TtsAudio {
    pub mime: String,
    pub bytes: Vec<u8>,
}

fn wrap_pcm_wav(pcm: &[u8], sample_rate: u32) -> Vec<u8> {
    let data_len = pcm.len() as u32;
    let byte_rate = sample_rate * 2;
    let mut wav = Vec::with_capacity(44 + pcm.len());
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + data_len).to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes()); // PCM
    wav.extend_from_slice(&1u16.to_le_bytes()); // mono
    wav.extend_from_slice(&sample_rate.to_le_bytes());
    wav.extend_from_slice(&byte_rate.to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes()); // block align
    wav.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_len.to_le_bytes());
    wav.extend_from_slice(pcm);
    wav
}

async fn gemini_tts(client: &reqwest::Client, key: &str, text: &str, voice: &str) -> Result<TtsAudio, String> {
    use base64::Engine;
    let body = json!({
        "contents": [{ "parts": [{ "text": text }] }],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {
                "voiceConfig": {
                    "prebuiltVoiceConfig": { "voiceName": voice }
                }
            }
        }
    });
    let resp = client
        .post("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent")
        .header("x-goog-api-key", key)
        .json(&body)
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| format!("Gemini TTS error: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Gemini TTS HTTP {}", resp.status()));
    }
    let val: Value = resp.json().await.map_err(|e| format!("Gemini TTS json: {e}"))?;
    let inline = &val["candidates"][0]["content"]["parts"][0]["inlineData"];
    let b64 = inline["data"].as_str().ok_or("No audio data in Gemini TTS")?;
    let mime = inline["mimeType"].as_str().unwrap_or("audio/L16;rate=24000");
    let raw = base64::engine::general_purpose::STANDARD
        .decode(b64)
        .map_err(|e| format!("Base64 error: {e}"))?;
    if mime.contains("L16") || mime.contains("pcm") {
        let rate = mime
            .split("rate=")
            .nth(1)
            .and_then(|s| s.split(';').next())
            .and_then(|s| s.trim().parse::<u32>().ok())
            .unwrap_or(24000);
        return Ok(TtsAudio {
            mime: "audio/wav".into(),
            bytes: wrap_pcm_wav(&raw, rate),
        });
    }
    Ok(TtsAudio {
        mime: mime.to_string(),
        bytes: raw,
    })
}

#[tauri::command]
pub async fn tts_speak(
    app: AppHandle,
    text: String,
    lang: String,
    voice: Option<String>,
) -> Result<TtsAudio, String> {
    let s = settings::load(&app);
    let client = client_for(&s.proxy)?;
    let trimmed = text.trim();
    if let Some(name) = voice.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
        let key = s.effective_key().ok_or("Нет API-ключа")?;
        return gemini_tts(&client, &key, trimmed, name).await;
    }
    if let Some(key) = s.effective_key() {
        if let Ok(audio) = gemini_tts(&client, &key, trimmed, "Charon").await {
            return Ok(audio);
        }
    }
    let short: String = trimmed.chars().take(180).collect();
    let url = reqwest::Url::parse_with_params(
        "https://translate.google.com/translate_tts",
        &[
            ("ie", "UTF-8"),
            ("client", "tw-ob"),
            ("tl", lang.trim()),
            ("q", short.as_str()),
        ],
    )
    .map_err(|e| format!("TTS url error: {e}"))?;
    let resp = client
        .get(url)
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)")
        .timeout(std::time::Duration::from_secs(15))
        .send()
        .await
        .map_err(|e| format!("TTS error: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("TTS HTTP {}", resp.status()));
    }
    let bytes = resp.bytes().await.map_err(|e| format!("TTS read error: {e}"))?;
    Ok(TtsAudio {
        mime: "audio/mpeg".into(),
        bytes: bytes.to_vec(),
    })
}
