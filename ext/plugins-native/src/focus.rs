use nsh_core::prelude::*;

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
