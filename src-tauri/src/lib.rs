pub mod ai;
pub mod commands;
pub mod config;
pub mod duplicates;
pub mod export;
pub mod folding;
pub mod models;
pub mod queue;
pub mod scanner;
pub mod scoring;
pub mod security;

use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct AppInfo {
    pub name: &'static str,
    pub version: &'static str,
    pub mode: &'static str,
}

#[tauri::command]
fn ping() -> AppInfo {
    AppInfo {
        name: "DiskRadar AI",
        version: env!("CARGO_PKG_VERSION"),
        mode: "read-only-v1",
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::AppState::default())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            ping,
            commands::list_disks,
            commands::validate_target_path,
            commands::get_settings,
            commands::update_settings,
            commands::verify_and_list_models,
            commands::test_gemini_connection,
            commands::prepare_scan,
            commands::finalize_scan,
            commands::start_scan,
            commands::cancel_scan,
            commands::run_phase2,
            commands::list_tree_children,
            commands::delete_item,
            commands::export_report,
        ])
        .run(tauri::generate_context!())
        .expect("error while running DiskRadar AI");
}
