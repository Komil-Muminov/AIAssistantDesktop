mod document;
mod memory;
mod modify;
mod open;
mod paths;
mod remind;
mod screen;
mod search;
mod shell;
mod system;
mod web;

use serde_json::{json, Value};
use tauri::AppHandle;

pub type ToolResult = Result<Value, String>;

#[tauri::command]
pub fn system_info(app: AppHandle) -> Value {
    let folders: serde_json::Map<String, Value> = paths::known_folders(&app)
        .into_iter()
        .map(|(n, p)| (n.to_string(), json!(p.display().to_string())))
        .collect();
    json!({ "os": std::env::consts::OS, "folders": folders })
}

#[tauri::command]
pub async fn run_tool(app: AppHandle, name: String, args: Value) -> Result<Value, String> {
    if name == "fetch_url" {
        return web::fetch_url(&app, &args).await;
    }
    tauri::async_runtime::spawn_blocking(move || dispatch(&app, &name, &args))
        .await
        .map_err(|e| e.to_string())?
}

fn dispatch(app: &AppHandle, name: &str, args: &Value) -> ToolResult {
    match name {
        "search_files" => search::search_files(app, args),
        "list_directory" => search::list_directory(app, args),
        "read_text_file" => search::read_text_file(app, args),
        "open_path" => open::open_path(app, args),
        "open_url" => open::open_url(app, args),
        "launch_app" => open::launch_app(args),
        "read_clipboard" => open::read_clipboard(app),
        "capture_screen" => screen::capture_screen(app),
        "read_document" => document::read_document(app, args),
        "remember" => memory::remember(app, args),
        "forget" => memory::forget(app, args),
        "set_reminder" => remind::set_reminder(app, args),
        "list_reminders" => remind::list_reminders(app),
        "cancel_reminder" => remind::cancel_reminder(app, args),
        "system_control" => system::system_control(args),
        "write_clipboard" => open::write_clipboard(app, args),
        "create_folder" => modify::create_folder(app, args),
        "move_path" => modify::move_path(app, args),
        "delete_to_trash" => modify::delete_to_trash(app, args),
        "write_text_file" => modify::write_text_file(app, args),
        "run_command" => shell::run_command(args),
        other => Err(format!("неизвестное действие «{other}»")),
    }
}
