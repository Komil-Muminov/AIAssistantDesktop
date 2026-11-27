use serde_json::{json, Value};
use tauri::AppHandle;

use crate::{gemini, settings};

const MAX_BODY_BYTES: usize = 512 * 1024;
const MAX_TEXT_CHARS: usize = 20_000;

fn extract_title(html: &str) -> String {
    let lower = html.to_ascii_lowercase();
    let Some(start) = lower.find("<title") else {
        return String::new();
    };
    let Some(gt) = lower[start..].find('>') else {
        return String::new();
    };
    let content_start = start + gt + 1;
    let Some(end) = lower[content_start..].find("</title>") else {
        return String::new();
    };
    html[content_start..content_start + end].trim().to_string()
}

fn html_to_text(html: &str) -> String {
    let mut out = String::with_capacity(html.len().min(MAX_TEXT_CHARS));
    let mut in_tag = false;
    let mut skip_block: Option<&str> = None;
    let bytes = html.as_bytes();
    let mut i = 0;

    while i < bytes.len() && out.len() < MAX_TEXT_CHARS * 2 {
        if let Some(end_tag) = skip_block {
            if html[i..].len() >= end_tag.len()
                && html[i..i + end_tag.len()].eq_ignore_ascii_case(end_tag)
            {
                i += end_tag.len();
                skip_block = None;
                continue;
            }
            i += html[i..].chars().next().map_or(1, |c| c.len_utf8());
            continue;
        }

        let ch = html[i..].chars().next().unwrap_or(' ');
        let step = ch.len_utf8();
        if ch == '<' {
            let rest = &html[i..];
            if rest.len() >= 7 && rest[..7].eq_ignore_ascii_case("<script") {
                skip_block = Some("</script>");
            } else if rest.len() >= 6 && rest[..6].eq_ignore_ascii_case("<style") {
                skip_block = Some("</style>");
            } else {
                in_tag = true;
            }
            if !out.ends_with(' ') && !out.ends_with('\n') {
                out.push(' ');
            }
            i += step;
            continue;
        }
        if in_tag {
            if ch == '>' {
                in_tag = false;
            }
            i += step;
            continue;
        }
        if ch.is_whitespace() {
            if !out.ends_with(' ') && !out.ends_with('\n') {
                out.push(' ');
            }
        } else {
            out.push(ch);
        }
        i += step;
    }

    out.chars().take(MAX_TEXT_CHARS).collect::<String>().trim().to_string()
}

pub async fn fetch_url(app: &AppHandle, args: &Value) -> Result<Value, String> {
    let url = args["url"]
        .as_str()
        .map(str::trim)
        .filter(|u| !u.is_empty())
        .ok_or("Не указан адрес url")?;
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("Поддерживаются только http:// и https:// адреса".into());
    }

    let s = settings::load(app);
    let client = gemini::client_for(&s.proxy)?;
    let resp = client
        .get(url)
        .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) PhenomenAI/0.1")
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| format!("Не удалось открыть страницу: {e}"))?;

    let status = resp.status().as_u16();
    let final_url = resp.url().to_string();
    let content_type = resp
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Ошибка чтения ответа: {e}"))?;
    let slice = &bytes[..bytes.len().min(MAX_BODY_BYTES)];
    let raw = String::from_utf8_lossy(slice);
    let is_html = content_type.contains("html") || raw.contains("<html") || raw.contains("<HTML");
    let title = if is_html { extract_title(&raw) } else { String::new() };
    let content = if is_html {
        html_to_text(&raw)
    } else {
        raw.chars().take(MAX_TEXT_CHARS).collect()
    };

    Ok(json!({
        "url": final_url,
        "status": status,
        "title": title,
        "content": content,
    }))
}
