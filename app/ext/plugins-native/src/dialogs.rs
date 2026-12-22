use nsh_core::main_thread::MainThreadError;
use nsh_core::prelude::*;

/// Native file and folder pickers returning absolute paths.
#[module]
pub struct Dialogs;

#[module]
impl Dialogs {
    /// Shows an open panel and resolves with JSON `{ "paths": string[] }`.
    pub async fn pick_files(options: String) -> Result<String, JsError> {
        map_main(run_on_main_thread(move || pick_files_main(&options)).await)
    }

    /// Shows a folder picker and resolves with JSON `{ "path": string | null }`.
    pub async fn pick_folder() -> Result<String, JsError> {
        map_main(run_on_main_thread(pick_folder_main).await)
    }
}

fn map_main(result: Result<Result<String, String>, MainThreadError>) -> Result<String, JsError> {
    match result {
        Ok(Ok(value)) => Ok(value),
        Ok(Err(message)) => Err(JsError::Error(message)),
        Err(error) => Err(JsError::Error(error.to_string())),
    }
}

#[cfg(target_os = "macos")]
fn pick_files_main(options: &str) -> Result<String, String> {
    use nsh_platform_macos::objc2::MainThreadMarker;
    use nsh_platform_macos::objc2_app_kit::{NSModalResponseOK, NSOpenPanel};
    use nsh_platform_macos::objc2_foundation::{NSArray, NSString};

    let parsed: serde_json::Value = if options.trim().is_empty() {
        serde_json::json!({})
    } else {
        serde_json::from_str(options).map_err(|error| format!("选项不是合法 JSON：{error}"))?
    };
    let multiple = parsed.get("multiple").and_then(|value| value.as_bool()).unwrap_or(true);
    let extensions: Vec<String> = parsed
        .get("extensions")
        .and_then(|value| value.as_array())
        .map(|items| {
            items
                .iter()
                .filter_map(|item| item.as_str())
                .map(|item| item.trim_start_matches('.').trim_start_matches("*.").to_owned())
                .filter(|item| !item.is_empty())
                .collect()
        })
        .unwrap_or_default();
    let mtm = MainThreadMarker::new().ok_or_else(|| "不在主线程".to_owned())?;
    let panel = NSOpenPanel::openPanel(mtm);
    panel.setCanChooseFiles(true);
    panel.setCanChooseDirectories(false);
    panel.setAllowsMultipleSelection(multiple);
    if !extensions.is_empty() {
        let values: Vec<_> = extensions.iter().map(|item| NSString::from_str(item)).collect();
        let list = NSArray::from_retained_slice(&values);
        panel.setAllowedFileTypes(Some(&list));
    }
    if panel.runModal() != NSModalResponseOK {
        return Ok(serde_json::json!({ "paths": [] }).to_string());
    }
    let paths: Vec<String> = panel
        .URLs()
        .iter()
        .filter_map(|url| url.path().map(|path| path.to_string()))
        .collect();
    Ok(serde_json::json!({ "paths": paths }).to_string())
}

#[cfg(target_os = "macos")]
fn pick_folder_main() -> Result<String, String> {
    use nsh_platform_macos::objc2::MainThreadMarker;
    use nsh_platform_macos::objc2_app_kit::{NSModalResponseOK, NSOpenPanel};

    let mtm = MainThreadMarker::new().ok_or_else(|| "不在主线程".to_owned())?;
    let panel = NSOpenPanel::openPanel(mtm);
    panel.setCanChooseFiles(false);
    panel.setCanChooseDirectories(true);
    panel.setAllowsMultipleSelection(false);
    if panel.runModal() != NSModalResponseOK {
        return Ok(serde_json::json!({ "path": null }).to_string());
    }
    let path = panel.URLs().iter().find_map(|url| url.path().map(|path| path.to_string()));
    Ok(serde_json::json!({ "path": path }).to_string())
}

#[cfg(not(target_os = "macos"))]
fn pick_files_main(_options: &str) -> Result<String, String> {
    Err("当前平台暂不支持原生文件选择对话框".to_owned())
}

#[cfg(not(target_os = "macos"))]
fn pick_folder_main() -> Result<String, String> {
    Err("当前平台暂不支持原生目录选择对话框".to_owned())
}
