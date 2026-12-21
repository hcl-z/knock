use nsh_core::prelude::*;
#[cfg(any(target_os = "macos", target_os = "windows"))]
use std::path::{Path, PathBuf};

/// Installed application discovery from appcatalog.
#[module]
pub struct Apps;

#[module]
impl Apps {
    /// Lists installed applications as JSON.
    pub fn list(data_dir: String) -> String {
        let apps: Vec<_> = appcatalog::applications()
            .unwrap_or_default()
            .into_iter()
            .filter(keep_app)
            .collect();
        let items: Vec<serde_json::Value> = apps
            .iter()
            .map(|app| {
                let icon = icon_for(app, &data_dir);
                let path = app.registration.to_string_lossy().into_owned();
                let mut value = serde_json::json!({
                    "name": app.name,
                    "path": path,
                    "icon": icon,
                });
                if let Some(id) = app_identity(app) {
                    value["id"] = serde_json::json!(id);
                }
                if let Some(launch) = launch_for(app) {
                    value["launch"] = serde_json::json!(launch);
                }
                value
            })
            .collect();
        serde_json::to_string(&items).unwrap_or_else(|_| "[]".to_owned())
    }
}

fn keep_app(app: &appcatalog::Application) -> bool {
    #[cfg(target_os = "macos")]
    {
        let registration = app.registration.to_string_lossy();
        if registration.starts_with("/System/Library/CoreServices/") || registration.starts_with("/Network/Applications/") {
            return false;
        }
    }
    let _ = app;
    true
}

fn app_identity(app: &appcatalog::Application) -> Option<String> {
    use appcatalog::IdentityKind;
    let kinds = [
        IdentityKind::MacBundleIdentifier,
        IdentityKind::LinuxDesktopId,
        IdentityKind::WindowsExecutablePath,
        IdentityKind::LinuxWaylandAppId,
        IdentityKind::WindowsExecutableName,
        IdentityKind::LinuxStartupWmClass,
    ];
    kinds.iter().find_map(|kind| {
        app.identities
            .iter()
            .find(|identity| identity.kind() == *kind)
            .map(|identity| identity.value().to_owned())
    })
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn encode_png(width: u32, height: u32, rgba: &[u8]) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut out, width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder.write_header().ok()?;
        writer.write_image_data(rgba).ok()?;
    }
    Some(out)
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn icon_cache_path(data_dir: &str, key: &str) -> Option<PathBuf> {
    if data_dir.is_empty() {
        return None;
    }
    let dir = Path::new(data_dir).join("app-icons");
    std::fs::create_dir_all(&dir).ok()?;
    let mut hash: u32 = 5381;
    for unit in key.encode_utf16() {
        hash = hash.wrapping_mul(33) ^ u32::from(unit);
    }
    let base = key.rsplit(['/', '\\']).next().unwrap_or("app");
    let base: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-') {
                c
            } else {
                '_'
            }
        })
        .collect();
    Some(dir.join(format!("{base}-{hash:x}-64.png")))
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn cached_icon(data_dir: &str, key: &str) -> Option<String> {
    let path = icon_cache_path(data_dir, key)?;
    if !path.is_file() {
        return None;
    }
    Some(path.to_string_lossy().into_owned())
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn store_icon(data_dir: &str, key: &str, png: &[u8]) -> Option<String> {
    let path = icon_cache_path(data_dir, key)?;
    std::fs::write(&path, png).ok()?;
    Some(path.to_string_lossy().into_owned())
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn inline_icon(png: &[u8]) -> String {
    nsh_core::platform::clipboard::data_uri("image/png", png)
}

#[cfg(target_os = "macos")]
fn icon_for(app: &appcatalog::Application, data_dir: &str) -> Option<String> {
    let key = app.registration.to_string_lossy();
    if let Some(cached) = cached_icon(data_dir, &key) {
        return Some(cached);
    }
    let identity = app
        .identities
        .iter()
        .find(|identity| identity.kind() == appcatalog::IdentityKind::MacBundleIdentifier)?;
    let png = match appcatalog::application_icon(identity, 64).ok().flatten() {
        Some(bitmap) => encode_png(bitmap.width(), bitmap.height(), bitmap.rgba())?,
        None => render_file_icon(&key, 64)?,
    };
    if let Some(stored) = store_icon(data_dir, &key, &png) {
        return Some(stored);
    }
    Some(inline_icon(&png))
}

#[cfg(target_os = "macos")]
fn render_file_icon(path: &str, size: u32) -> Option<Vec<u8>> {
    use nsh_platform_macos::objc2::AnyThread as _;
    use nsh_platform_macos::objc2::rc::autoreleasepool;
    use nsh_platform_macos::objc2_app_kit::{
        NSBitmapFormat, NSBitmapImageRep, NSCompositingOperation, NSDeviceRGBColorSpace, NSGraphicsContext, NSWorkspace,
    };
    use nsh_platform_macos::objc2_foundation::{NSPoint, NSRect, NSSize, NSString};

    let edge = isize::try_from(size).ok()?;
    autoreleasepool(|_| {
        let workspace = NSWorkspace::sharedWorkspace();
        let icon = workspace.iconForFile(&NSString::from_str(path));
        let bitmap = unsafe {
            NSBitmapImageRep::initWithBitmapDataPlanes_pixelsWide_pixelsHigh_bitsPerSample_samplesPerPixel_hasAlpha_isPlanar_colorSpaceName_bytesPerRow_bitsPerPixel(
                NSBitmapImageRep::alloc(),
                std::ptr::null_mut(),
                edge,
                edge,
                8,
                4,
                true,
                false,
                NSDeviceRGBColorSpace,
                0,
                0,
            )?
        };
        let context = NSGraphicsContext::graphicsContextWithBitmapImageRep(&bitmap)?;
        NSGraphicsContext::saveGraphicsState_class();
        NSGraphicsContext::setCurrentContext(Some(&context));
        icon.drawInRect_fromRect_operation_fraction(
            NSRect::new(NSPoint::new(0., 0.), NSSize::new(f64::from(size), f64::from(size))),
            NSRect::ZERO,
            NSCompositingOperation::SourceOver,
            1.0,
        );
        NSGraphicsContext::restoreGraphicsState_class();
        let unwanted = NSBitmapFormat::AlphaFirst
            | NSBitmapFormat::AlphaNonpremultiplied
            | NSBitmapFormat::FloatingPointSamples;
        if bitmap.bitmapFormat().intersects(unwanted) {
            return None;
        }
        let pixel_edge = usize::try_from(size).ok()?;
        let row_bytes = pixel_edge.checked_mul(4)?;
        let source_stride = usize::try_from(bitmap.bytesPerRow()).ok()?;
        let source = bitmap.bitmapData();
        if source.is_null() || source_stride < row_bytes {
            return None;
        }
        let mut rgba = vec![0u8; row_bytes.checked_mul(pixel_edge)?];
        for (row, target) in rgba.chunks_exact_mut(row_bytes).enumerate() {
            unsafe {
                std::ptr::copy_nonoverlapping(source.add(row.checked_mul(source_stride)?), target.as_mut_ptr(), row_bytes);
            }
        }
        unpremultiply(&mut rgba);
        encode_png(size, size, &rgba)
    })
}

#[cfg(target_os = "macos")]
fn unpremultiply(rgba: &mut [u8]) {
    let (pixels, _) = rgba.as_chunks_mut::<4>();
    for pixel in pixels {
        let alpha = u32::from(pixel[3]);
        if alpha == 0 || alpha == 255 {
            continue;
        }
        for channel in &mut pixel[..3] {
            *channel = u8::try_from((u32::from(*channel) * 255 + alpha / 2) / alpha).unwrap_or(u8::MAX);
        }
    }
}

#[cfg(target_os = "linux")]
fn icon_for(app: &appcatalog::Application, _data_dir: &str) -> Option<String> {
    match app.icon.as_ref()? {
        appcatalog::IconSource::File(path) => Some(path.to_string_lossy().into_owned()),
        appcatalog::IconSource::Theme(name) => freedesktop_icons::lookup(name)
            .with_size(64)
            .find()
            .map(|path| path.to_string_lossy().into_owned()),
        _ => None,
    }
}

#[cfg(target_os = "windows")]
fn icon_for(app: &appcatalog::Application, data_dir: &str) -> Option<String> {
    let key = app.registration.to_string_lossy();
    if let Some(cached) = cached_icon(data_dir, &key) {
        return Some(cached);
    }
    let source = match app.icon.as_ref()? {
        appcatalog::IconSource::Executable(path) | appcatalog::IconSource::File(path) => path.clone(),
        appcatalog::IconSource::WindowsResource { path, .. } => path.clone(),
        _ => app.executable.clone()?,
    };
    let image = windows_icons::get_icon_by_path_with_size(&source, windows_icons::IconSize::Medium).ok()?;
    let png = encode_png(image.width(), image.height(), image.as_raw())?;
    if let Some(stored) = store_icon(data_dir, &key, &png) {
        return Some(stored);
    }
    Some(inline_icon(&png))
}

#[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
fn icon_for(_app: &appcatalog::Application, _data_dir: &str) -> Option<String> {
    None
}

#[cfg(target_os = "linux")]
fn launch_for(app: &appcatalog::Application) -> Option<Vec<Vec<String>>> {
    let registration = app.registration.to_string_lossy().into_owned();
    let mut commands = vec![vec!["gio".to_owned(), "launch".to_owned(), registration]];
    if let Some(identity) = app
        .identities
        .iter()
        .find(|identity| identity.kind() == appcatalog::IdentityKind::LinuxDesktopId)
    {
        commands.push(vec!["gtk-launch".to_owned(), identity.value().to_owned()]);
    }
    Some(commands)
}

#[cfg(not(target_os = "linux"))]
fn launch_for(_app: &appcatalog::Application) -> Option<Vec<Vec<String>>> {
    None
}
