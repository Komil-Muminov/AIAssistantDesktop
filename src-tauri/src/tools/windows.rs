use serde_json::{json, Value};

use super::paths::arg_str;
use super::ToolResult;

const LIST_SCRIPT: &str = "Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } | Select-Object -First 40 @{n='app';e={$_.ProcessName}}, @{n='title';e={$_.MainWindowTitle}} | ConvertTo-Json -Compress";

const ACT_SCRIPT: &str = r#"
$n = $env:PHENOMEN_TARGET
$p = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and ($_.ProcessName -like "*$n*" -or $_.MainWindowTitle -like "*$n*") } | Select-Object -First 1
if (-not $p) { 'NOTFOUND'; exit }
Add-Type -Name U -Namespace PhenomenWin -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int c); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);'
$h = $p.MainWindowHandle
switch ($env:PHENOMEN_ACTION) {
  'focus' { [void][PhenomenWin.U]::ShowWindow($h, 9); [void][PhenomenWin.U]::SetForegroundWindow($h) }
  'minimize' { [void][PhenomenWin.U]::ShowWindow($h, 6) }
  'maximize' { [void][PhenomenWin.U]::ShowWindow($h, 3); [void][PhenomenWin.U]::SetForegroundWindow($h) }
  'close' { [void]$p.CloseMainWindow() }
}
"$($p.ProcessName)|$($p.MainWindowTitle)"
"#;

#[cfg(windows)]
fn powershell(script: &str, envs: &[(&str, &str)]) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let out = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .envs(envs.iter().copied())
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

#[cfg(not(windows))]
fn powershell(_script: &str, _envs: &[(&str, &str)]) -> Result<String, String> {
    Err("доступно только в Windows".into())
}

#[cfg(windows)]
fn show_desktop() {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{keybd_event, KEYEVENTF_KEYUP, VK_LWIN};
    const VK_D: u8 = 0x44;
    unsafe {
        keybd_event(VK_LWIN as u8, 0, 0, 0);
        keybd_event(VK_D, 0, 0, 0);
        keybd_event(VK_D, 0, KEYEVENTF_KEYUP, 0);
        keybd_event(VK_LWIN as u8, 0, KEYEVENTF_KEYUP, 0);
    }
}

#[cfg(not(windows))]
fn show_desktop() {}

pub fn window_control(args: &Value) -> ToolResult {
    let action = arg_str(args, "action")?;
    match action {
        "list" => {
            let raw = powershell(LIST_SCRIPT, &[])?;
            let windows: Value = serde_json::from_str(&raw).unwrap_or(Value::Null);
            Ok(json!({ "windows": if windows.is_object() { json!([windows]) } else { windows } }))
        }
        "show_desktop" => {
            show_desktop();
            Ok(json!({ "done": action }))
        }
        "focus" | "minimize" | "maximize" | "close" => {
            let target = arg_str(args, "app")?;
            let out = powershell(ACT_SCRIPT, &[("PHENOMEN_TARGET", target), ("PHENOMEN_ACTION", action)])?;
            if out == "NOTFOUND" || out.is_empty() {
                return Err(format!("не нашёл открытое окно «{target}». Вызови action=list, чтобы увидеть окна"));
            }
            let (app, title) = out.split_once('|').unwrap_or((&out, ""));
            Ok(json!({ "done": action, "app": app, "title": title }))
        }
        other => Err(format!("неизвестное действие «{other}»")),
    }
}
