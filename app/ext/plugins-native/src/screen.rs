use nsh_core::main_thread::MainThreadError;
use nsh_core::prelude::*;

#[module]
pub struct Screen;

#[module]
impl Screen {
    pub async fn displays() -> Result<String, JsError> {
        #[cfg(target_os = "macos")]
        {
            flatten(run_on_main_thread(displays_main).await)
        }
        #[cfg(not(target_os = "macos"))]
        {
            Err(JsError::Error("当前平台暂不支持屏幕信息".to_owned()))
        }
    }

    pub async fn cursor() -> Result<String, JsError> {
        #[cfg(target_os = "macos")]
        {
            cursor_macos().map_err(JsError::Error)
        }
        #[cfg(not(target_os = "macos"))]
        {
            Err(JsError::Error("当前平台暂不支持读取光标位置".to_owned()))
        }
    }

    pub async fn capture(options: String) -> Result<String, JsError> {
        #[cfg(target_os = "macos")]
        {
            flatten(run_on_main_thread(move || capture_main(&options)).await)
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = options;
            Err(JsError::Error("当前平台暂不支持屏幕截图".to_owned()))
        }
    }

    pub async fn color_pick() -> Result<String, JsError> {
        #[cfg(target_os = "macos")]
        {
            color_pick_macos().await
        }
        #[cfg(not(target_os = "macos"))]
        {
            Err(JsError::Error("当前平台暂不支持屏幕取色".to_owned()))
        }
    }

    pub async fn keyboard_tap(key: String, modifiers: String) -> Result<(), JsError> {
        #[cfg(target_os = "macos")]
        {
            keyboard_tap_macos(&key, &modifiers).map_err(JsError::Error)
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = (key, modifiers);
            Err(JsError::Error("当前平台暂不支持模拟键盘输入".to_owned()))
        }
    }

    pub async fn mouse_move(x: f64, y: f64) -> Result<(), JsError> {
        #[cfg(target_os = "macos")]
        {
            mouse_move_macos(x, y).map_err(JsError::Error)
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = (x, y);
            Err(JsError::Error("当前平台暂不支持模拟鼠标输入".to_owned()))
        }
    }

    pub async fn mouse_click(x: f64, y: f64, button: String, count: u32) -> Result<(), JsError> {
        #[cfg(target_os = "macos")]
        {
            mouse_click_macos(x, y, &button, count).map_err(JsError::Error)
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = (x, y, button, count);
            Err(JsError::Error("当前平台暂不支持模拟鼠标输入".to_owned()))
        }
    }

    pub async fn mouse_drag(from_x: f64, from_y: f64, to_x: f64, to_y: f64) -> Result<(), JsError> {
        #[cfg(target_os = "macos")]
        {
            mouse_drag_macos(from_x, from_y, to_x, to_y).map_err(JsError::Error)
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = (from_x, from_y, to_x, to_y);
            Err(JsError::Error("当前平台暂不支持模拟鼠标输入".to_owned()))
        }
    }
}

fn flatten<T>(result: Result<Result<T, String>, MainThreadError>) -> Result<T, JsError> {
    match result {
        Ok(Ok(value)) => Ok(value),
        Ok(Err(message)) => Err(JsError::Error(message)),
        Err(error) => Err(JsError::Error(error.to_string())),
    }
}

#[cfg(target_os = "macos")]
fn displays_main() -> Result<String, String> {
    use nsh_platform_macos::objc2::MainThreadMarker;
    use nsh_platform_macos::objc2_app_kit::NSScreen;
    use objc2_core_graphics::{
        CGDisplayBounds, CGDisplayPixelsHigh, CGDisplayPixelsWide, CGMainDisplayID,
    };

    let mtm = MainThreadMarker::new().ok_or_else(|| "不在主线程".to_owned())?;
    let main_id = CGMainDisplayID();
    let screens = NSScreen::screens(mtm);
    let primary_height = screens
        .iter()
        .find(|screen| screen.CGDirectDisplayID() == main_id)
        .map(|screen| screen.frame().size.height)
        .or_else(|| screens.iter().next().map(|screen| screen.frame().size.height))
        .unwrap_or(0.0);
    let mut items: Vec<(bool, f64, f64, serde_json::Value)> = Vec::new();
    for screen in screens.iter() {
        let id = screen.CGDirectDisplayID();
        if id == 0 {
            continue;
        }
        let bounds = CGDisplayBounds(id);
        let visible = screen.visibleFrame();
        let pixel_width = CGDisplayPixelsWide(id);
        let pixel_height = CGDisplayPixelsHigh(id);
        let backing = screen.backingScaleFactor();
        let scale = if backing > 0.0 {
            backing
        } else {
            pixel_width as f64 / bounds.size.width.max(1.0)
        };
        let primary = id == main_id;
        let value = serde_json::json!({
            "id": id,
            "primary": primary,
            "bounds": {
                "x": bounds.origin.x,
                "y": bounds.origin.y,
                "width": bounds.size.width,
                "height": bounds.size.height,
            },
            "workArea": {
                "x": visible.origin.x,
                "y": primary_height - (visible.origin.y + visible.size.height),
                "width": visible.size.width,
                "height": visible.size.height,
            },
            "pixelWidth": pixel_width,
            "pixelHeight": pixel_height,
            "scaleFactor": scale,
            "name": screen.localizedName().to_string(),
        });
        items.push((!primary, bounds.origin.y, bounds.origin.x, value));
    }
    items.sort_by(|a, b| {
        a.0.cmp(&b.0)
            .then(a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal))
            .then(a.2.partial_cmp(&b.2).unwrap_or(std::cmp::Ordering::Equal))
    });
    let values: Vec<serde_json::Value> = items.into_iter().map(|item| item.3).collect();
    Ok(serde_json::Value::Array(values).to_string())
}

#[cfg(target_os = "macos")]
fn cursor_macos() -> Result<String, String> {
    use objc2_core_graphics::CGEvent;
    let event = CGEvent::new(None).ok_or_else(|| "无法读取光标位置".to_owned())?;
    let point = CGEvent::location(Some(&event));
    Ok(serde_json::json!({ "x": point.x, "y": point.y }).to_string())
}

#[cfg(target_os = "macos")]
#[allow(deprecated)]
fn capture_main(options: &str) -> Result<String, String> {
    use nsh_platform_macos::objc2::rc::autoreleasepool;
    use nsh_platform_macos::objc2::runtime::AnyObject;
    use nsh_platform_macos::objc2_app_kit::{
        NSBitmapImageFileType, NSBitmapImageRep, NSBitmapImageRepPropertyKey,
    };
    use nsh_platform_macos::objc2_foundation::{NSDictionary, NSPoint, NSRect, NSSize};
    use objc2_core_graphics::{
        CGDisplayBounds, CGDisplayCreateImage, CGImage, CGMainDisplayID,
        CGPreflightScreenCaptureAccess, CGRequestScreenCaptureAccess,
    };

    let parsed: serde_json::Value = if options.trim().is_empty() {
        serde_json::json!({})
    } else {
        serde_json::from_str(options).map_err(|error| format!("截图选项不是合法 JSON：{error}"))?
    };
    let display_id = parsed
        .get("display")
        .and_then(|value| value.as_u64())
        .map(|value| value as u32)
        .unwrap_or_else(|| CGMainDisplayID());
    let rect = parsed
        .get("rect")
        .and_then(|value| value.as_object())
        .map(|object| {
            let read = |key: &str| object.get(key).and_then(|item| item.as_f64());
            match (read("x"), read("y"), read("width"), read("height")) {
                (Some(x), Some(y), Some(width), Some(height)) => Ok((x, y, width, height)),
                _ => Err("rect 需要 x、y、width、height 四个数字".to_owned()),
            }
        })
        .transpose()?;
    if !CGPreflightScreenCaptureAccess() {
        let _ = CGRequestScreenCaptureAccess();
        if !CGPreflightScreenCaptureAccess() {
            return Err("需要在系统设置中授权屏幕录制".to_owned());
        }
    }
    let bounds = CGDisplayBounds(display_id);
    if bounds.size.width <= 0.0 || bounds.size.height <= 0.0 {
        return Err("找不到显示器".to_owned());
    }
    let mut image = CGDisplayCreateImage(display_id).ok_or_else(|| "无法截取屏幕".to_owned())?;
    if let Some((rx, ry, rw, rh)) = rect {
        if rw <= 0.0 || rh <= 0.0 {
            return Err("截图区域必须大于 0".to_owned());
        }
        let image_width = CGImage::width(Some(&image)) as f64;
        let image_height = CGImage::height(Some(&image)) as f64;
        let scale_x = image_width / bounds.size.width;
        let scale_y = image_height / bounds.size.height;
        let px = (rx * scale_x).round().clamp(0.0, image_width);
        let py = (ry * scale_y).round().clamp(0.0, image_height);
        let pw = (rw * scale_x).round().min(image_width - px).max(0.0);
        let ph = (rh * scale_y).round().min(image_height - py).max(0.0);
        if pw < 1.0 || ph < 1.0 {
            return Err("截图区域超出显示器范围".to_owned());
        }
        let crop = NSRect::new(NSPoint::new(px, py), NSSize::new(pw, ph));
        image = CGImage::with_image_in_rect(Some(&image), crop)
            .ok_or_else(|| "裁剪截图失败".to_owned())?;
    }
    let width = CGImage::width(Some(&image));
    let height = CGImage::height(Some(&image));
    let bytes = autoreleasepool(|_| {
        let rep = NSBitmapImageRep::initWithCGImage(
            <NSBitmapImageRep as nsh_platform_macos::objc2::AnyThread>::alloc(),
            &image,
        );
        let properties = NSDictionary::<NSBitmapImageRepPropertyKey, AnyObject>::new();
        let data = unsafe {
            rep.representationUsingType_properties(NSBitmapImageFileType::PNG, &properties)
        };
        data.map(|data| data.to_vec())
    })
    .ok_or_else(|| "PNG 编码失败".to_owned())?;
    let data_url = format!("data:image/png;base64,{}", base64_encode(&bytes));
    Ok(serde_json::json!({ "dataUrl": data_url, "width": width, "height": height }).to_string())
}

#[cfg(target_os = "macos")]
fn base64_encode(bytes: &[u8]) -> String {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or(0) as u32;
        let b2 = chunk.get(2).copied().unwrap_or(0) as u32;
        let combined = (b0 << 16) | (b1 << 8) | b2;
        out.push(ALPHABET[((combined >> 18) & 63) as usize] as char);
        out.push(ALPHABET[((combined >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(ALPHABET[((combined >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(ALPHABET[(combined & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

#[cfg(target_os = "macos")]
struct SharedAnswer<T> {
    value: Option<T>,
    waker: Option<std::task::Waker>,
}

#[cfg(target_os = "macos")]
struct AnswerSlot<T> {
    shared: std::sync::Arc<std::sync::Mutex<SharedAnswer<T>>>,
}

#[cfg(target_os = "macos")]
impl<T: Send> AnswerSlot<T> {
    fn send(&self, value: T) {
        let waker = {
            let mut shared = self.shared.lock().unwrap_or_else(|error| error.into_inner());
            shared.value = Some(value);
            shared.waker.take()
        };
        if let Some(waker) = waker {
            waker.wake();
        }
    }
}

#[cfg(target_os = "macos")]
impl<T> Clone for AnswerSlot<T> {
    fn clone(&self) -> Self {
        Self {
            shared: self.shared.clone(),
        }
    }
}

#[cfg(target_os = "macos")]
struct AnswerWait<T> {
    shared: std::sync::Arc<std::sync::Mutex<SharedAnswer<T>>>,
}

#[cfg(target_os = "macos")]
impl<T> std::future::Future for AnswerWait<T> {
    type Output = T;

    fn poll(
        self: std::pin::Pin<&mut Self>,
        cx: &mut std::task::Context<'_>,
    ) -> std::task::Poll<Self::Output> {
        let mut shared = self.shared.lock().unwrap_or_else(|error| error.into_inner());
        match shared.value.take() {
            Some(value) => std::task::Poll::Ready(value),
            None => {
                shared.waker = Some(cx.waker().clone());
                std::task::Poll::Pending
            }
        }
    }
}

#[cfg(target_os = "macos")]
fn answer_slot<T>() -> (AnswerSlot<T>, AnswerWait<T>) {
    let shared = std::sync::Arc::new(std::sync::Mutex::new(SharedAnswer {
        value: None,
        waker: None,
    }));
    (
        AnswerSlot {
            shared: shared.clone(),
        },
        AnswerWait { shared },
    )
}

#[cfg(target_os = "macos")]
thread_local! {
    static SAMPLER: std::cell::RefCell<Option<nsh_platform_macos::objc2::rc::Retained<nsh_platform_macos::objc2_app_kit::NSColorSampler>>> = const { std::cell::RefCell::new(None) };
}

#[cfg(target_os = "macos")]
async fn color_pick_macos() -> Result<String, JsError> {
    use block2::RcBlock;
    use nsh_platform_macos::objc2::rc::autoreleasepool;
    use nsh_platform_macos::objc2_app_kit::{NSColor, NSColorSampler, NSColorSpace};

    let (slot, wait) = answer_slot::<Option<String>>();
    let setup = run_on_main_thread(move || -> Result<(), String> {
        autoreleasepool(|_| {
            let sampler = NSColorSampler::new();
            let handler_slot = slot.clone();
            let handler: RcBlock<dyn Fn(*mut NSColor)> = RcBlock::new(move |color: *mut NSColor| {
                let value = if color.is_null() {
                    None
                } else {
                    let color = unsafe { &*color };
                    let space = NSColorSpace::sRGBColorSpace();
                    let converted = color.colorUsingColorSpace(&space);
                    let color = converted.as_deref().unwrap_or(color);
                    let channel = |value: f64| (value.clamp(0.0, 1.0) * 255.0).round() as u8;
                    let r = channel(color.redComponent());
                    let g = channel(color.greenComponent());
                    let b = channel(color.blueComponent());
                    Some(format!("#{r:02x}{g:02x}{b:02x}"))
                };
                handler_slot.send(value);
                SAMPLER.with(|state| *state.borrow_mut() = None);
            });
            unsafe {
                sampler.showSamplerWithSelectionHandler(&*handler);
            }
            SAMPLER.with(|state| *state.borrow_mut() = Some(sampler));
            Ok(())
        })
    })
    .await;
    match setup {
        Ok(Ok(())) => {}
        Ok(Err(message)) => return Err(JsError::Error(message)),
        Err(error) => return Err(JsError::Error(error.to_string())),
    }
    let value = wait.await;
    Ok(serde_json::json!({ "hex": value }).to_string())
}

#[cfg(target_os = "macos")]
fn preflight_events() -> Result<(), String> {
    use objc2_core_graphics::{CGPreflightPostEventAccess, CGRequestPostEventAccess};
    if CGPreflightPostEventAccess() {
        return Ok(());
    }
    let _ = CGRequestPostEventAccess();
    if CGPreflightPostEventAccess() {
        Ok(())
    } else {
        Err("需要辅助功能授权才能模拟键盘和鼠标".to_owned())
    }
}

#[cfg(target_os = "macos")]
fn modifier_flags(modifiers: &[String]) -> Result<objc2_core_graphics::CGEventFlags, String> {
    use objc2_core_graphics::CGEventFlags;
    let mut flags = CGEventFlags::empty();
    for raw in modifiers {
        match raw.trim().to_lowercase().as_str() {
            "" => {}
            "cmd" | "command" | "meta" | "super" => flags |= CGEventFlags::MaskCommand,
            "shift" => flags |= CGEventFlags::MaskShift,
            "alt" | "option" | "opt" => flags |= CGEventFlags::MaskAlternate,
            "ctrl" | "control" => flags |= CGEventFlags::MaskControl,
            "fn" | "function" => flags |= CGEventFlags::MaskSecondaryFn,
            other => return Err(format!("不支持的修饰键：{other}")),
        }
    }
    Ok(flags)
}

#[cfg(target_os = "macos")]
fn key_code(key: &str) -> Option<u16> {
    let name = key.trim().to_lowercase();
    let code = match name.as_str() {
        "a" => 0,
        "s" => 1,
        "d" => 2,
        "f" => 3,
        "h" => 4,
        "g" => 5,
        "z" => 6,
        "x" => 7,
        "c" => 8,
        "v" => 9,
        "b" => 11,
        "q" => 12,
        "w" => 13,
        "e" => 14,
        "r" => 15,
        "y" => 16,
        "t" => 17,
        "1" => 18,
        "2" => 19,
        "3" => 20,
        "4" => 21,
        "6" => 22,
        "5" => 23,
        "=" => 24,
        "9" => 25,
        "7" => 26,
        "-" => 27,
        "8" => 28,
        "0" => 29,
        "]" => 30,
        "o" => 31,
        "u" => 32,
        "[" => 33,
        "i" => 34,
        "p" => 35,
        "return" | "enter" => 36,
        "l" => 37,
        "j" => 38,
        "'" => 39,
        "k" => 40,
        ";" => 41,
        "\\" => 42,
        "," => 43,
        "/" => 44,
        "n" => 45,
        "m" => 46,
        "." => 47,
        "tab" => 48,
        "space" => 49,
        "`" => 50,
        "backspace" | "delete" => 51,
        "escape" | "esc" => 53,
        "command" | "cmd" | "meta" | "super" => 55,
        "shift" => 56,
        "capslock" | "caps" => 57,
        "option" | "alt" | "opt" => 58,
        "control" | "ctrl" => 59,
        "function" | "fn" => 63,
        "f1" => 122,
        "f2" => 120,
        "f3" => 99,
        "f4" => 118,
        "f5" => 96,
        "f6" => 97,
        "f7" => 98,
        "f8" => 100,
        "f9" => 101,
        "f10" => 109,
        "f11" => 103,
        "f12" => 111,
        "home" => 115,
        "end" => 119,
        "pageup" | "page-up" => 116,
        "pagedown" | "page-down" => 121,
        "forwarddelete" | "forward-delete" | "del" => 117,
        "up" | "arrowup" | "arrow-up" => 126,
        "down" | "arrowdown" | "arrow-down" => 125,
        "left" | "arrowleft" | "arrow-left" => 123,
        "right" | "arrowright" | "arrow-right" => 124,
        _ => return None,
    };
    Some(code)
}

#[cfg(target_os = "macos")]
fn keyboard_tap_macos(key: &str, modifiers: &str) -> Result<(), String> {
    use objc2_core_graphics::{
        CGEvent, CGEventSource, CGEventSourceStateID, CGEventTapLocation,
    };
    let parsed: Vec<String> = if modifiers.trim().is_empty() {
        Vec::new()
    } else {
        serde_json::from_str(modifiers).map_err(|error| format!("修饰键不是合法 JSON：{error}"))?
    };
    let flags = modifier_flags(&parsed)?;
    let code = key_code(key).ok_or_else(|| format!("不支持的按键：{key}"))?;
    preflight_events()?;
    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
        .ok_or_else(|| "无法创建输入事件源".to_owned())?;
    for down in [true, false] {
        let event = CGEvent::new_keyboard_event(Some(&source), code, down)
            .ok_or_else(|| "无法创建键盘事件".to_owned())?;
        CGEvent::set_flags(Some(&event), flags);
        CGEvent::post(CGEventTapLocation::HIDEventTap, Some(&event));
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn warp_pointer(x: f64, y: f64) {
    use nsh_platform_macos::objc2_foundation::NSPoint;
    use objc2_core_graphics::CGWarpMouseCursorPosition;
    let _ = CGWarpMouseCursorPosition(NSPoint::new(x, y));
}

#[cfg(target_os = "macos")]
fn post_mouse(
    source: &objc2_core_graphics::CGEventSource,
    event_type: objc2_core_graphics::CGEventType,
    x: f64,
    y: f64,
    button: objc2_core_graphics::CGMouseButton,
    click_state: Option<i64>,
) -> Result<(), String> {
    use nsh_platform_macos::objc2_foundation::NSPoint;
    use objc2_core_graphics::{CGEvent, CGEventField, CGEventTapLocation};
    let event = CGEvent::new_mouse_event(Some(source), event_type, NSPoint::new(x, y), button)
        .ok_or_else(|| "无法创建鼠标事件".to_owned())?;
    if let Some(state) = click_state {
        CGEvent::set_integer_value_field(Some(&event), CGEventField::MouseEventClickState, state);
    }
    CGEvent::post(CGEventTapLocation::HIDEventTap, Some(&event));
    Ok(())
}

#[cfg(target_os = "macos")]
fn mouse_move_macos(x: f64, y: f64) -> Result<(), String> {
    use objc2_core_graphics::{
        CGEventSource, CGEventSourceStateID, CGEventType, CGMouseButton,
    };
    preflight_events()?;
    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
        .ok_or_else(|| "无法创建输入事件源".to_owned())?;
    warp_pointer(x, y);
    post_mouse(
        &source,
        CGEventType::MouseMoved,
        x,
        y,
        CGMouseButton::Left,
        None,
    )
}

#[cfg(target_os = "macos")]
fn mouse_click_macos(x: f64, y: f64, button: &str, count: u32) -> Result<(), String> {
    use objc2_core_graphics::{
        CGEventSource, CGEventSourceStateID, CGEventType, CGMouseButton,
    };
    if count == 0 || count > 3 {
        return Err("点击次数只能是 1 到 3".to_owned());
    }
    let (down, up, mouse_button) = match button.trim().to_lowercase().as_str() {
        "" | "left" => (
            CGEventType::LeftMouseDown,
            CGEventType::LeftMouseUp,
            CGMouseButton::Left,
        ),
        "right" => (
            CGEventType::RightMouseDown,
            CGEventType::RightMouseUp,
            CGMouseButton::Right,
        ),
        "middle" | "center" => (
            CGEventType::OtherMouseDown,
            CGEventType::OtherMouseUp,
            CGMouseButton::Center,
        ),
        other => return Err(format!("不支持的鼠标按键：{other}")),
    };
    preflight_events()?;
    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
        .ok_or_else(|| "无法创建输入事件源".to_owned())?;
    warp_pointer(x, y);
    for state in 1..=count as i64 {
        post_mouse(&source, down, x, y, mouse_button, Some(state))?;
        post_mouse(&source, up, x, y, mouse_button, Some(state))?;
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn mouse_drag_macos(from_x: f64, from_y: f64, to_x: f64, to_y: f64) -> Result<(), String> {
    use objc2_core_graphics::{
        CGEventSource, CGEventSourceStateID, CGEventType, CGMouseButton,
    };
    preflight_events()?;
    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState)
        .ok_or_else(|| "无法创建输入事件源".to_owned())?;
    warp_pointer(from_x, from_y);
    post_mouse(
        &source,
        CGEventType::MouseMoved,
        from_x,
        from_y,
        CGMouseButton::Left,
        None,
    )?;
    post_mouse(
        &source,
        CGEventType::LeftMouseDown,
        from_x,
        from_y,
        CGMouseButton::Left,
        None,
    )?;
    let steps = 8;
    for step in 1..=steps {
        let ratio = step as f64 / steps as f64;
        let x = from_x + (to_x - from_x) * ratio;
        let y = from_y + (to_y - from_y) * ratio;
        post_mouse(
            &source,
            CGEventType::LeftMouseDragged,
            x,
            y,
            CGMouseButton::Left,
            None,
        )?;
        std::thread::sleep(std::time::Duration::from_millis(8));
    }
    post_mouse(
        &source,
        CGEventType::LeftMouseUp,
        to_x,
        to_y,
        CGMouseButton::Left,
        None,
    )
}
