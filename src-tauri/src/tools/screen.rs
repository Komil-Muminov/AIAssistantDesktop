use base64::Engine;
use image::{imageops::FilterType, DynamicImage};
use serde_json::json;
use std::io::Cursor;
use std::time::Duration;
use tauri::{AppHandle, Manager};

use super::ToolResult;

const MAX_WIDTH: u32 = 1600;
const JPEG_QUALITY: u8 = 80;
const HIDE_DELAY: Duration = Duration::from_millis(300);

fn capture_primary() -> Result<DynamicImage, String> {
    let monitors = xcap::Monitor::all().map_err(|e| e.to_string())?;
    let monitor = monitors
        .iter()
        .find(|m| m.is_primary().unwrap_or(false))
        .or(monitors.first())
        .ok_or("монитор не найден")?;
    let shot = monitor.capture_image().map_err(|e| e.to_string())?;
    Ok(DynamicImage::ImageRgba8(shot))
}

fn to_jpeg_base64(img: DynamicImage) -> Result<String, String> {
    let img = if img.width() > MAX_WIDTH {
        img.resize(MAX_WIDTH, u32::MAX, FilterType::Triangle)
    } else {
        img
    };
    let mut buf = Cursor::new(Vec::new());
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut buf, JPEG_QUALITY)
        .encode_image(&img.to_rgb8())
        .map_err(|e| e.to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(buf.into_inner()))
}

pub fn capture_screen(app: &AppHandle) -> ToolResult {
    let window = app.get_webview_window("main");
    let was_visible = window.as_ref().is_some_and(|w| w.is_visible().unwrap_or(false));
    if let Some(w) = window.as_ref().filter(|_| was_visible) {
        let _ = w.hide();
        std::thread::sleep(HIDE_DELAY);
    }
    let shot = capture_primary();
    if let Some(w) = window.as_ref().filter(|_| was_visible) {
        let _ = w.show();
    }
    Ok(json!({ "inline_base64": to_jpeg_base64(shot?)?, "inline_mime": "image/jpeg" }))
}
