use nsh_core::prelude::*;

/// System clipboard extras not covered by the NSH clipboard module.
#[module]
pub struct Pasteboard;

#[module]
impl Pasteboard {
    /// Writes local file paths (JSON array) to the clipboard as file URLs.
    pub async fn write_files(paths: String) -> Result<(), JsError> {
        #[cfg(target_os = "macos")]
        {
            use nsh_platform_macos::objc2::rc::{autoreleasepool, Retained};
            use nsh_platform_macos::objc2::runtime::ProtocolObject;
            use nsh_platform_macos::objc2_app_kit::{NSPasteboard, NSPasteboardWriting};
            use nsh_platform_macos::objc2_foundation::{NSArray, NSString, NSURL};

            let parsed: Vec<String> = serde_json::from_str(&paths).map_err(|error| JsError::Type(format!("paths 必须是字符串数组：{error}")))?;
            autoreleasepool(|_| {
                let urls: Vec<Retained<ProtocolObject<dyn NSPasteboardWriting>>> = parsed
                    .iter()
                    .map(|path| {
                        let url = NSURL::fileURLWithPath(&NSString::from_str(path));
                        ProtocolObject::from_retained(url)
                    })
                    .collect();
                let board = NSPasteboard::generalPasteboard();
                board.clearContents();
                let objects = NSArray::from_retained_slice(&urls);
                board.writeObjects(&objects);
            });
            Ok(())
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = paths;
            Err(JsError::Error("当前平台暂不支持写入文件到剪贴板".to_owned()))
        }
    }
}
