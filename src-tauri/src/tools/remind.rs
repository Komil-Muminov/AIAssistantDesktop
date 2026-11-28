use serde_json::{json, Value};
use tauri::AppHandle;

use super::paths::arg_str;
use super::ToolResult;
use crate::reminders::{self, now_ms};
use crate::store::{self, REMINDERS};

pub fn set_reminder(app: &AppHandle, args: &Value) -> ToolResult {
    let text = arg_str(args, "text")?;
    let minutes = args
        .get("in_minutes")
        .and_then(Value::as_f64)
        .ok_or("передай in_minutes или at (ЧЧ:ММ)")?;
    let r = reminders::add(app, text, minutes)?;
    Ok(json!({ "scheduled": r["text"], "id": r["id"], "in_minutes": minutes }))
}

pub fn list_reminders(app: &AppHandle) -> ToolResult {
    let now = now_ms();
    let items: Vec<Value> = store::read_list(app, REMINDERS)
        .into_iter()
        .map(|r| {
            let left = (r["at"].as_i64().unwrap_or(now) - now).max(0) as f64 / 60_000.0;
            json!({ "id": r["id"], "text": r["text"], "minutes_left": (left * 10.0).round() / 10.0 })
        })
        .collect();
    Ok(json!({ "reminders": items }))
}

pub fn cancel_reminder(app: &AppHandle, args: &Value) -> ToolResult {
    let id = args.get("id").and_then(Value::as_i64).ok_or("не передан параметр «id»")?;
    Ok(json!({ "cancelled": reminders::remove(app, id)? }))
}
