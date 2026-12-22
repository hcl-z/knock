use nsh_core::prelude::*;
#[cfg(target_os = "macos")]
use crate::ax;

/// Foreground application tracking, activation and synthetic paste.
#[module]
pub struct Focus;

#[module]
impl Focus {
    /// Returns the foreground application as JSON (`pid`, `bundle`, `name`, `self`), or "null" when unknown.
    pub fn current() -> String {
        #[cfg(target_os = "macos")]
        {
            current_macos().unwrap_or_else(|| "null".to_owned())
        }
        #[cfg(not(target_os = "macos"))]
        {
            "null".to_owned()
        }
    }

    /// Activates the running application with the given process id.
    pub fn activate(pid: i32) -> bool {
        #[cfg(target_os = "macos")]
        {
            activate_macos(pid)
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = pid;
            false
        }
    }

    /// Whether sending synthetic keystrokes is permitted.
    pub fn can_paste() -> bool {
        #[cfg(target_os = "macos")]
        {
            objc2_core_graphics::CGPreflightPostEventAccess()
        }
        #[cfg(not(target_os = "macos"))]
        {
            false
        }
    }

    /// Whether the process may read other apps' UI through Accessibility.
    pub fn trusted() -> bool {
        #[cfg(target_os = "macos")]
        {
            ax::trusted()
        }
        #[cfg(not(target_os = "macos"))]
        {
            false
        }
    }

    /// Asks macOS to show the Accessibility permission prompt when not trusted.
    pub fn request_trust() -> bool {
        #[cfg(target_os = "macos")]
        {
            ax::request_trust()
        }
        #[cfg(not(target_os = "macos"))]
        {
            false
        }
    }

    /// The selected text of the focused UI element in the frontmost app.
    pub fn selected_text() -> String {
        #[cfg(target_os = "macos")]
        {
            let Some((pid, _, _)) = frontmost_info() else {
                return String::new();
            };
            ax::selected_text(pid).unwrap_or_default()
        }
        #[cfg(not(target_os = "macos"))]
        {
            String::new()
        }
    }

    /// The selected text of the focused UI element in the app with `pid`.
    pub fn selected_text_for(pid: i32) -> String {
        #[cfg(target_os = "macos")]
        {
            ax::selected_text(pid).unwrap_or_default()
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = pid;
            String::new()
        }
    }

    /// The frontmost app and its focused window title as JSON, or "null".
    pub fn front_window() -> String {
        #[cfg(target_os = "macos")]
        {
            let Some((pid, _, name)) = frontmost_info() else {
                return "null".to_owned();
            };
            window_json(pid, name)
        }
        #[cfg(not(target_os = "macos"))]
        {
            "null".to_owned()
        }
    }

    /// The app with `pid` and its focused window title as JSON, or "null".
    pub fn window_for(pid: i32) -> String {
        #[cfg(target_os = "macos")]
        {
            use nsh_platform_macos::objc2::rc::autoreleasepool;
            use nsh_platform_macos::objc2_app_kit::NSRunningApplication;
            let name = autoreleasepool(|_| {
                NSRunningApplication::runningApplicationWithProcessIdentifier(pid)
                    .and_then(|app| app.localizedName().map(|value| value.to_string()))
            });
            let Some(name) = name else {
                return "null".to_owned();
            };
            window_json(pid, Some(name))
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = pid;
            "null".to_owned()
        }
    }

    /// POSIX paths of the items selected in Finder as a JSON array.
    pub fn finder_items() -> String {
        #[cfg(target_os = "macos")]
        {
            finder_items_macos()
        }
        #[cfg(not(target_os = "macos"))]
        {
            "[]".to_owned()
        }
    }

    /// Sends one synthetic Cmd+V keystroke to the frontmost application.
    pub fn paste() -> bool {
        #[cfg(target_os = "macos")]
        {
            paste_macos()
        }
        #[cfg(not(target_os = "macos"))]
        {
            false
        }
    }
}

#[cfg(target_os = "macos")]
fn frontmost_info() -> Option<(i32, Option<String>, Option<String>)> {
    use nsh_platform_macos::objc2::rc::autoreleasepool;
    use nsh_platform_macos::objc2_app_kit::NSWorkspace;
    autoreleasepool(|_| {
        let app = NSWorkspace::sharedWorkspace().frontmostApplication()?;
        let pid = app.processIdentifier();
        let bundle = app.bundleIdentifier().map(|value| value.to_string());
        let name = app.localizedName().map(|value| value.to_string());
        Some((pid, bundle, name))
    })
}

#[cfg(target_os = "macos")]
fn window_json(pid: i32, name: Option<String>) -> String {
    let title = ax::focused_window_title(pid).unwrap_or_default();
    serde_json::json!({
        "application": name.unwrap_or_default(),
        "title": title,
    })
    .to_string()
}

#[cfg(target_os = "macos")]
fn finder_items_macos() -> String {
    let script = "tell application \"Finder\"\nset output to \"\"\nrepeat with item in (selection as alias list)\nset output to output & POSIX path of item & linefeed\nend repeat\nreturn output\nend tell";
    let output = match std::process::Command::new("osascript").arg("-e").arg(script).output() {
        Ok(output) if output.status.success() => output,
        _ => return "[]".to_owned(),
    };
    let text = String::from_utf8_lossy(&output.stdout);
    let paths: Vec<String> = text
        .lines()
        .map(|line| line.trim().to_owned())
        .filter(|line| !line.is_empty())
        .collect();
    serde_json::to_string(&paths).unwrap_or_else(|_| "[]".to_owned())
}

#[cfg(target_os = "macos")]
fn current_macos() -> Option<String> {
    use nsh_platform_macos::objc2::rc::autoreleasepool;
    use nsh_platform_macos::objc2_app_kit::NSWorkspace;
    autoreleasepool(|_| {
        let app = NSWorkspace::sharedWorkspace().frontmostApplication()?;
        let pid = app.processIdentifier();
        let bundle = app.bundleIdentifier().map(|value| value.to_string());
        let name = app.localizedName().map(|value| value.to_string());
        let is_self = pid == std::process::id() as i32;
        Some(serde_json::json!({ "pid": pid, "bundle": bundle, "name": name, "self": is_self }).to_string())
    })
}

#[cfg(target_os = "macos")]
fn activate_macos(pid: i32) -> bool {
    use nsh_platform_macos::objc2::rc::autoreleasepool;
    use nsh_platform_macos::objc2_app_kit::{NSApplicationActivationOptions, NSRunningApplication};
    autoreleasepool(|_| {
        let Some(app) = NSRunningApplication::runningApplicationWithProcessIdentifier(pid) else {
            return false;
        };
        #[allow(deprecated)]
        app.activateWithOptions(NSApplicationActivationOptions::ActivateIgnoringOtherApps)
    })
}

#[cfg(target_os = "macos")]
fn paste_macos() -> bool {
    use objc2_core_graphics::{
        CGEvent, CGEventFlags, CGEventSource, CGEventSourceStateID, CGEventTapLocation, CGPreflightPostEventAccess,
    };
    if !CGPreflightPostEventAccess() {
        return false;
    }
    const KEY_V: u16 = 9;
    let Some(source) = CGEventSource::new(CGEventSourceStateID::HIDSystemState) else {
        return false;
    };
    let Some(key_down) = CGEvent::new_keyboard_event(Some(&source), KEY_V, true) else {
        return false;
    };
    let Some(key_up) = CGEvent::new_keyboard_event(Some(&source), KEY_V, false) else {
        return false;
    };
    CGEvent::set_flags(Some(&key_down), CGEventFlags::MaskCommand);
    CGEvent::set_flags(Some(&key_up), CGEventFlags::MaskCommand);
    CGEvent::post(CGEventTapLocation::HIDEventTap, Some(&key_down));
    CGEvent::post(CGEventTapLocation::HIDEventTap, Some(&key_up));
    true
}
