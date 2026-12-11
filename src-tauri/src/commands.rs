use crate::process::{ServerProcessManager, ServerStatusPayload};
use crate::runtime::{RuntimeValidationResult, ServerRuntime};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
pub fn get_platform() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "macos"
    }
    #[cfg(target_os = "windows")]
    {
        "windows"
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        "other"
    }
}

#[tauri::command]
pub fn validate_oas_root(root: String) -> RuntimeValidationResult {
    match ServerRuntime::load(&root) {
        Ok(rt) => rt.to_validation_result(),
        Err(err) => RuntimeValidationResult {
            valid: false,
            root,
            python: None,
            git: None,
            adb: None,
            error: Some(err),
        },
    }
}

#[tauri::command]
pub fn read_deploy_yaml(root: String) -> Result<String, String> {
    let path = PathBuf::from(root.trim()).join("config").join("deploy.yaml");
    if !path.is_file() {
        return Err("File not found".to_string());
    }
    fs::read_to_string(&path).map_err(|e| format!("Error reading file: {e}"))
}

#[tauri::command]
pub fn write_deploy_yaml(root: String, content: String) -> Result<RuntimeValidationResult, String> {
    let path = PathBuf::from(root.trim()).join("config").join("deploy.yaml");
    if !path.is_file() {
        return Err("File not found".to_string());
    }
    fs::write(&path, content).map_err(|e| format!("Error writing file: {e}"))?;
    Ok(validate_oas_root(root))
}

#[tauri::command]
pub fn start_oas_server(
    app: AppHandle,
    state: State<'_, ServerProcessManager>,
    root: String,
) -> Result<(), String> {
    state.start(app, root)
}

#[tauri::command]
pub fn stop_oas_server(
    app: AppHandle,
    state: State<'_, ServerProcessManager>,
) -> Result<(), String> {
    state.stop(Some(&app));
    Ok(())
}

#[tauri::command]
pub fn get_server_status(state: State<'_, ServerProcessManager>) -> ServerStatusPayload {
    state.status()
}

#[tauri::command]
pub fn reveal_path_dir(app: AppHandle, path: String) -> Result<(), String> {
    let target = PathBuf::from(path.trim());
    let dir = if target.is_dir() {
        target
    } else {
        target
            .parent()
            .map(PathBuf::from)
            .ok_or_else(|| "Invalid path".to_string())?
    };
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Failed to open directory: {e}"))
}
