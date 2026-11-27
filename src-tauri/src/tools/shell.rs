use serde_json::{json, Value};
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

const MAX_OUTPUT_CHARS: usize = 12_000;

fn trim_output(bytes: &[u8]) -> String {
    let text = String::from_utf8_lossy(bytes);
    let trimmed = text.trim();
    if trimmed.chars().count() <= MAX_OUTPUT_CHARS {
        return trimmed.to_string();
    }
    let truncated: String = trimmed.chars().take(MAX_OUTPUT_CHARS).collect();
    format!("{truncated}\n…[обрезано]")
}

pub fn run_command(args: &Value) -> Result<Value, String> {
    let command = args["command"]
        .as_str()
        .map(str::trim)
        .filter(|c| !c.is_empty())
        .ok_or("Не указана команда")?;

    let mut cmd = if cfg!(target_os = "windows") {
        let mut c = Command::new("powershell");
        c.args(["-NoProfile", "-NonInteractive", "-Command", command]);
        #[cfg(target_os = "windows")]
        c.creation_flags(0x0800_0000);
        c
    } else {
        let mut c = Command::new("sh");
        c.args(["-c", command]);
        c
    };

    if let Some(cwd) = args["cwd"].as_str().map(str::trim).filter(|s| !s.is_empty()) {
        cmd.current_dir(cwd);
    }

    let output = cmd
        .output()
        .map_err(|e| format!("Не удалось запустить команду: {e}"))?;

    Ok(json!({
        "exit_code": output.status.code().unwrap_or(-1),
        "stdout": trim_output(&output.stdout),
        "stderr": trim_output(&output.stderr),
    }))
}
