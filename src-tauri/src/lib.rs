mod commands;
mod process;
mod runtime;

use process::ServerProcessManager;
use tauri::{Manager, RunEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let process_manager = ServerProcessManager::new();
    let app = tauri::Builder::default()
        .manage(process_manager.clone())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            commands::get_platform,
            commands::validate_oas_root,
            commands::read_deploy_yaml,
            commands::write_deploy_yaml,
            commands::start_oas_server,
            commands::stop_oas_server,
            commands::get_server_status,
            commands::reveal_path_dir,
        ])
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                #[cfg(target_os = "windows")]
                {
                    let _ = window.set_decorations(false);
                }
                let _ = window.show();
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building OASX Tauri application");

    app.run(move |_app_handle, event| {
        if let RunEvent::Exit = event {
            process_manager.stop(None);
        }
    });
}
