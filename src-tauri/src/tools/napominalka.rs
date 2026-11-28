use std::path::PathBuf;

use serde_json::{json, Map, Value};

use super::paths::arg_str;
use super::ToolResult;
use crate::reminders::now_ms;

const EXE: &str = "Napominalka\\napominalka.exe";
const STATE: &str = "com.napominalka.app\\state.json";
const COMMAND_ARG: &str = "--command";
const SETTINGS_KEYS: [&str; 6] = ["enabled", "sound", "everyMin", "eyesSec", "longEvery", "longMin"];
const STATE_WAIT_MS: u64 = 700;

fn env_path(var: &str, tail: &str) -> Option<PathBuf> {
    std::env::var_os(var).map(|base| PathBuf::from(base).join(tail))
}

fn minutes_left(at: i64, now: i64) -> f64 {
    ((at - now).max(0) as f64 / 6_000.0).round() / 10.0
}

fn status() -> ToolResult {
    let path = env_path("APPDATA", STATE).ok_or("не найдена папка данных")?;
    let raw = std::fs::read_to_string(&path)
        .map_err(|_| "Напоминалка ещё не сообщила своё состояние — возможно, она не запущена или старой версии".to_string())?;
    let state: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let now = now_ms();
    let reminders: Vec<Value> = state["reminders"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .map(|r| json!({ "id": r["id"], "text": r["text"], "minutes_left": minutes_left(r["dueAt"].as_i64().unwrap_or(now), now) }))
        .collect();
    let b = &state["breaks"];
    let paused = b["pausedUntil"].as_i64().unwrap_or(0);
    let next = b["nextAt"].as_i64().unwrap_or(0);
    Ok(json!({
        "reminders": reminders,
        "breaks": {
            "enabled": b["enabled"], "sound": b["sound"], "every_min": b["everyMin"], "eyes_sec": b["eyesSec"],
            "long_every": b["longEvery"], "long_min": b["longMin"], "active_now": b["active"],
            "paused_minutes_left": if paused > 0 { json!(minutes_left(paused, now)) } else { Value::Null },
            "next_in_minutes": if next > 0 { json!(minutes_left(next, now)) } else { Value::Null },
            "next_kind": b["nextKind"],
        }
    }))
}

fn build_command(action: &str, args: &Value) -> Result<Value, String> {
    let mut cmd = Map::new();
    cmd.insert("action".into(), json!(action));
    match action {
        "add_reminder" => {
            cmd.insert("text".into(), json!(arg_str(args, "text")?));
            let minutes = args.get("minutes").and_then(Value::as_f64).ok_or("нужен параметр minutes")?;
            if !(1.0..=480.0).contains(&minutes) {
                return Err("Напоминалка принимает от 1 до 480 минут — для большего срока используй set_reminder".into());
            }
            cmd.insert("minutes".into(), json!(minutes.round()));
        }
        "remove_reminder" => {
            cmd.insert("id".into(), json!(arg_str(args, "id")?));
        }
        "pause" => {
            let value = args.get("pause").and_then(Value::as_str).unwrap_or("30");
            cmd.insert("minutes".into(), if value == "tomorrow" { json!("tomorrow") } else { json!(value.parse::<u32>().unwrap_or(30)) });
        }
        "break_now" => {
            cmd.insert("kind".into(), json!(args.get("kind").and_then(Value::as_str).unwrap_or("eyes")));
        }
        "settings" => {
            for key in SETTINGS_KEYS {
                if let Some(v) = args.get(key) {
                    cmd.insert(key.into(), v.clone());
                }
            }
        }
        "resume" | "open_panel" => {}
        other => return Err(format!("неизвестное действие «{other}»")),
    }
    Ok(Value::Object(cmd))
}

pub fn napominalka(args: &Value) -> ToolResult {
    let action = arg_str(args, "action")?;
    let command = if action == "status" { json!({ "action": "export_state" }) } else { build_command(action, args)? };
    let exe = env_path("LOCALAPPDATA", EXE).filter(|p| p.exists()).ok_or("Напоминалка не установлена")?;
    std::process::Command::new(exe)
        .args([COMMAND_ARG, &command.to_string()])
        .spawn()
        .map_err(|e| format!("не удалось связаться с Напоминалкой: {e}"))?;
    std::thread::sleep(std::time::Duration::from_millis(STATE_WAIT_MS));
    if action == "status" {
        return status();
    }
    Ok(json!({ "sent": command, "state": status().ok() }))
}
