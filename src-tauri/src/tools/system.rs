use serde_json::{json, Value};

use super::paths::arg_str;
use super::ToolResult;

const VOLUME_STEP_PERCENT: u64 = 2;
const VOLUME_STEPS_FULL: u32 = 50;

#[cfg(windows)]
fn press(vk: u16, times: u32) {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{keybd_event, KEYEVENTF_KEYUP};
    for _ in 0..times {
        unsafe {
            keybd_event(vk as u8, 0, 0, 0);
            keybd_event(vk as u8, 0, KEYEVENTF_KEYUP, 0);
        }
    }
}

#[cfg(not(windows))]
fn press(_vk: u16, _times: u32) {}

#[cfg(windows)]
fn hidden(cmd: &str, args: &[&str]) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new(cmd)
        .args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(not(windows))]
fn hidden(cmd: &str, args: &[&str]) -> Result<(), String> {
    std::process::Command::new(cmd).args(args).spawn().map(|_| ()).map_err(|e| e.to_string())
}

fn percent(args: &Value) -> Result<u64, String> {
    args.get("value")
        .and_then(Value::as_u64)
        .map(|v| v.min(100))
        .ok_or_else(|| "нужен параметр value от 0 до 100".to_string())
}

fn set_volume(value: u64) {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{VK_VOLUME_DOWN, VK_VOLUME_UP};
    press(VK_VOLUME_DOWN, VOLUME_STEPS_FULL);
    press(VK_VOLUME_UP, (value / VOLUME_STEP_PERCENT) as u32);
}

fn set_brightness(value: u64) -> Result<(), String> {
    let script = format!(
        "(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{{Timeout=1;Brightness={value}}})"
    );
    hidden("powershell", &["-NoProfile", "-Command", &script])
}

pub fn system_control(args: &Value) -> ToolResult {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE, VK_MEDIA_PREV_TRACK, VK_MEDIA_STOP, VK_VOLUME_DOWN, VK_VOLUME_MUTE, VK_VOLUME_UP,
    };
    let action = arg_str(args, "action")?;
    match action {
        "volume_set" => set_volume(percent(args)?),
        "volume_up" => press(VK_VOLUME_UP, 5),
        "volume_down" => press(VK_VOLUME_DOWN, 5),
        "mute_toggle" => press(VK_VOLUME_MUTE, 1),
        "brightness_set" => set_brightness(percent(args)?)?,
        "lock" => hidden("rundll32.exe", &["user32.dll,LockWorkStation"])?,
        "sleep" => hidden("rundll32.exe", &["powrprof.dll,SetSuspendState", "0,1,0"])?,
        "shutdown" => hidden("shutdown", &["/s", "/t", "5"])?,
        "restart" => hidden("shutdown", &["/r", "/t", "5"])?,
        "media_play_pause" => press(VK_MEDIA_PLAY_PAUSE, 1),
        "media_next" => press(VK_MEDIA_NEXT_TRACK, 1),
        "media_prev" => press(VK_MEDIA_PREV_TRACK, 1),
        "media_stop" => press(VK_MEDIA_STOP, 1),
        other => return Err(format!("неизвестное действие «{other}»")),
    }
    Ok(json!({ "done": action }))
}
