// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if let Some(code) = diskradar_ai_lib::security::delete::maybe_run_elevated_cli() {
        std::process::exit(code);
    }
    diskradar_ai_lib::run()
}
