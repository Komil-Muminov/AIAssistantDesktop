use serde_json::{json, Value};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;

use crate::store::{self, REMINDERS};

pub const REMINDER_EVENT: &str = "reminder";
const TITLE: &str = "⏰ Феномен напоминает";
const MAX_MINUTES: f64 = 60.0 * 24.0 * 30.0;

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or_default()
}

fn find(app: &AppHandle, id: i64) -> Option<Value> {
    store::read_list(app, REMINDERS)
        .into_iter()
        .find(|r| r["id"].as_i64() == Some(id))
}

pub fn remove(app: &AppHandle, id: i64) -> Result<bool, String> {
    let list = store::read_list(app, REMINDERS);
    let before = list.len();
    let kept: Vec<Value> = list.into_iter().filter(|r| r["id"].as_i64() != Some(id)).collect();
    let changed = kept.len() != before;
    store::write(app, REMINDERS, &json!(kept))?;
    Ok(changed)
}

fn fire(app: &AppHandle, reminder: &Value) {
    let text = reminder["text"].as_str().unwrap_or_default();
    let _ = app.notification().builder().title(TITLE).body(text).show();
    let _ = app.emit(REMINDER_EVENT, text);
}

pub fn schedule(app: AppHandle, id: i64, at: i64) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis((at - now_ms()).max(0) as u64));
        if let Some(reminder) = find(&app, id) {
            fire(&app, &reminder);
            let _ = remove(&app, id);
        }
    });
}

pub fn add(app: &AppHandle, text: &str, minutes: f64) -> Result<Value, String> {
    if !(0.0..=MAX_MINUTES).contains(&minutes) {
        return Err("напоминание можно поставить максимум на 30 дней вперёд".into());
    }
    let id = now_ms();
    let at = id + (minutes * 60_000.0) as i64;
    let reminder = json!({ "id": id, "text": text, "at": at });
    let mut list = store::read_list(app, REMINDERS);
    list.push(reminder.clone());
    store::write(app, REMINDERS, &json!(list))?;
    schedule(app.clone(), id, at);
    Ok(reminder)
}

pub fn restore(app: &AppHandle) {
    for r in store::read_list(app, REMINDERS) {
        if let (Some(id), Some(at)) = (r["id"].as_i64(), r["at"].as_i64()) {
            schedule(app.clone(), id, at);
        }
    }
}
