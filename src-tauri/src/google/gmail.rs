use base64::Engine;
use reqwest::Method;
use serde_json::{json, Value};
use tauri::AppHandle;

use super::api;

const BASE: &str = "https://gmail.googleapis.com/gmail/v1/users/me";
const MAX_BODY_CHARS: usize = 20_000;

fn header(msg: &Value, name: &str) -> String {
    msg["payload"]["headers"]
        .as_array()
        .and_then(|h| h.iter().find(|x| x["name"].as_str().is_some_and(|n| n.eq_ignore_ascii_case(name))))
        .and_then(|x| x["value"].as_str())
        .unwrap_or_default()
        .to_string()
}

fn decode(data: &str) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(data.trim_end_matches('='))
        .map(|b| String::from_utf8_lossy(&b).into_owned())
        .unwrap_or_default()
}

fn plain_text(part: &Value) -> Option<String> {
    let mime = part["mimeType"].as_str().unwrap_or_default();
    if mime == "text/plain" {
        return part["body"]["data"].as_str().map(decode);
    }
    part["parts"].as_array()?.iter().find_map(plain_text)
}

pub async fn search(app: &AppHandle, args: &Value) -> Result<Value, String> {
    let query = args["query"].as_str().unwrap_or("in:inbox");
    let max = args["max"].as_u64().unwrap_or(10).clamp(1, 25);
    let mut url = reqwest::Url::parse(&format!("{BASE}/messages")).map_err(|e| e.to_string())?;
    url.query_pairs_mut().append_pair("q", query).append_pair("maxResults", &max.to_string());
    let list = api(app, Method::GET, url.as_str(), None).await?;
    let mut out = Vec::new();
    for m in list["messages"].as_array().cloned().unwrap_or_default() {
        let id = m["id"].as_str().unwrap_or_default();
        let msg = api(app, Method::GET, &format!("{BASE}/messages/{id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date"), None).await?;
        out.push(json!({
            "id": id, "from": header(&msg, "From"), "subject": header(&msg, "Subject"), "date": header(&msg, "Date"),
            "snippet": msg["snippet"], "unread": msg["labelIds"].as_array().is_some_and(|l| l.iter().any(|x| x == "UNREAD")),
        }));
    }
    Ok(json!({ "messages": out }))
}

pub async fn read(app: &AppHandle, args: &Value) -> Result<Value, String> {
    let id = args["id"].as_str().ok_or("нужен id письма")?;
    let msg = api(app, Method::GET, &format!("{BASE}/messages/{id}?format=full"), None).await?;
    let body: String = plain_text(&msg["payload"]).unwrap_or_else(|| msg["snippet"].as_str().unwrap_or_default().to_string()).chars().take(MAX_BODY_CHARS).collect();
    Ok(json!({ "id": id, "thread_id": msg["threadId"], "from": header(&msg, "From"), "to": header(&msg, "To"), "subject": header(&msg, "Subject"), "date": header(&msg, "Date"), "message_id": header(&msg, "Message-ID"), "body": body }))
}

fn encode_mime(to: &str, subject: &str, body: &str, in_reply_to: &str) -> String {
    let b64 = base64::engine::general_purpose::STANDARD;
    let mut raw = format!("To: {to}\r\nSubject: =?UTF-8?B?{}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n", b64.encode(subject));
    if !in_reply_to.is_empty() {
        raw.push_str(&format!("In-Reply-To: {in_reply_to}\r\nReferences: {in_reply_to}\r\n"));
    }
    raw.push_str(&format!("\r\n{}", b64.encode(body)));
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(raw)
}

pub async fn compose(app: &AppHandle, args: &Value, send: bool) -> Result<Value, String> {
    let to = args["to"].as_str().ok_or("нужен адрес to")?;
    let subject = args["subject"].as_str().unwrap_or_default();
    let body = args["body"].as_str().unwrap_or_default();
    let raw = encode_mime(to, subject, body, args["in_reply_to"].as_str().unwrap_or_default());
    let mut message = json!({ "raw": raw });
    if let Some(thread) = args["thread_id"].as_str() {
        message["threadId"] = json!(thread);
    }
    if send {
        let r = api(app, Method::POST, &format!("{BASE}/messages/send"), Some(message)).await?;
        return Ok(json!({ "sent": true, "id": r["id"] }));
    }
    let r = api(app, Method::POST, &format!("{BASE}/drafts"), Some(json!({ "message": message }))).await?;
    Ok(json!({ "draft_created": true, "id": r["id"], "note": "черновик лежит в Gmail → Черновики" }))
}
