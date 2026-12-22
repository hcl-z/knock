use core_foundation::base::TCFType;
use core_foundation::boolean::CFBoolean;
use core_foundation::dictionary::CFDictionary;
use core_foundation::string::CFString;
use core_foundation_sys::base::{CFGetTypeID, CFRelease, CFTypeRef};
use core_foundation_sys::string::{CFStringGetTypeID, CFStringRef};
use std::ffi::c_void;

type AXUIElementRef = *const c_void;

#[link(name = "ApplicationServices", kind = "framework")]
unsafe extern "C" {
    fn AXIsProcessTrusted() -> bool;
    fn AXIsProcessTrustedWithOptions(options: *const c_void) -> bool;
    fn AXUIElementCreateApplication(pid: i32) -> AXUIElementRef;
    fn AXUIElementCopyAttributeValue(element: AXUIElementRef, attribute: CFStringRef, value: *mut CFTypeRef) -> i32;
}

fn release(value: CFTypeRef) {
    if !value.is_null() {
        unsafe { CFRelease(value) };
    }
}

fn copy_attribute(element: AXUIElementRef, attribute: &CFString) -> Option<CFTypeRef> {
    let mut value: CFTypeRef = std::ptr::null();
    let status = unsafe {
        AXUIElementCopyAttributeValue(element, attribute.as_concrete_TypeRef(), &mut value)
    };
    if status != 0 || value.is_null() {
        if !value.is_null() {
            release(value);
        }
        return None;
    }
    Some(value)
}

fn string_of(value: CFTypeRef) -> Option<String> {
    if value.is_null() {
        return None;
    }
    let is_string = unsafe { CFGetTypeID(value) == CFStringGetTypeID() };
    if !is_string {
        return None;
    }
    let string = unsafe { CFString::wrap_under_get_rule(value as CFStringRef) };
    Some(string.to_string())
}

fn focused_string(pid: i32, attribute: &'static str, focused: &'static str) -> Option<String> {
    let app = unsafe { AXUIElementCreateApplication(pid) };
    if app.is_null() {
        return None;
    }
    let attribute = CFString::from_static_string(attribute);
    let focused = CFString::from_static_string(focused);
    let result = (|| {
        let element = copy_attribute(app, &focused)?;
        let text = copy_attribute(element as AXUIElementRef, &attribute);
        release(element);
        let text = text?;
        let string = string_of(text);
        release(text);
        string
    })();
    release(app as CFTypeRef);
    result
}

pub fn trusted() -> bool {
    unsafe { AXIsProcessTrusted() }
}

pub fn request_trust() -> bool {
    if trusted() {
        return true;
    }
    let key = CFString::from_static_string("AXTrustedCheckOptionPrompt");
    let value = CFBoolean::true_value();
    let options = CFDictionary::from_CFType_pairs(&[(key.as_CFType(), value.as_CFType())]);
    unsafe { AXIsProcessTrustedWithOptions(options.as_concrete_TypeRef() as *const c_void) }
}

pub fn selected_text(pid: i32) -> Option<String> {
    if !trusted() {
        return None;
    }
    focused_string(pid, "AXSelectedText", "AXFocusedUIElement")
}

pub fn focused_window_title(pid: i32) -> Option<String> {
    if !trusted() {
        return None;
    }
    focused_string(pid, "AXTitle", "AXFocusedWindow")
}
