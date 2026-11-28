mod dictate;
mod gemini;
mod google;
mod reminders;
mod store;
mod wake;
mod settings;
mod tools;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

fn show_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn toggle_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let visible = w.is_visible().unwrap_or(false);
        let focused = w.is_focused().unwrap_or(false);
        if visible && focused {
            let _ = w.hide();
        } else {
            show_window(app);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            reminders::restore(app.handle());
            let hotkey = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
            let ptt = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyM);
            let dictation = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyD);
            app.handle().plugin(
                tauri_plugin_global_shortcut::Builder::new()
                    .with_handler(move |app, shortcut, event| {
                        if shortcut == &hotkey && event.state() == ShortcutState::Pressed {
                            toggle_window(app);
                        } else if shortcut == &ptt {
                            let down = event.state() == ShortcutState::Pressed;
                            if down {
                                show_window(app);
                            }
                            let _ = tauri::Emitter::emit(app, "push-to-talk", down);
                        } else if shortcut == &dictation {
                            let down = event.state() == ShortcutState::Pressed;
                            let _ = tauri::Emitter::emit(app, "dictate", down);
                        }
                    })
                    .build(),
            )?;
            if let Err(e) = app.global_shortcut().register(hotkey) {
                eprintln!("Не удалось занять Ctrl+Shift+Space: {e}");
            }
            if let Err(e) = app.global_shortcut().register(ptt) {
                eprintln!("Не удалось занять Ctrl+Shift+M: {e}");
            }
            if let Err(e) = app.global_shortcut().register(dictation) {
                eprintln!("Не удалось занять Ctrl+Shift+D: {e}");
            }

            let show = MenuItem::with_id(app, "show", "Показать Феномен", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            TrayIconBuilder::with_id("main")
                .icon(app.default_window_icon().cloned().expect("icon"))
                .tooltip("Феномен — Ctrl+Shift+Space")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "show" => show_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = e
                    {
                        show_window(tray.app_handle());
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            settings::get_settings,
            settings::save_settings,
            settings::get_autostart,
            settings::set_autostart,
            gemini::gemini_stream,
            gemini::gemini_cancel,
            gemini::tts_speak,
            store::store_get,
            store::store_set,
            gemini::verify_key,
            wake::load_wake_model,
            tools::run_tool,
            tools::system_info,
            dictate::transcribe_audio,
            dictate::paste_text,
            google::google_connect,
            google::google_status,
            google::google_disconnect,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
