use nsh_core::prelude::*;

#[cfg(target_os = "macos")]
mod ax;
mod apps;
mod dialogs;
mod files;
mod focus;
mod keychain;
mod pasteboard;
mod screen;

#[native_module("plugins-native")]
fn native(registry: &mut Registry) {
    registry.module::<apps::Apps>();
    registry.module::<dialogs::Dialogs>();
    registry.module::<files::Files>();
    registry.module::<focus::Focus>();
    registry.module::<keychain::Keychain>();
    registry.module::<pasteboard::Pasteboard>();
    registry.module::<screen::Screen>();
}

#[cfg(target_os = "macos")]
mod mini;

#[cfg(target_os = "macos")]
#[native_components(macos)]
fn components(components: &nsh_platform_macos::Components) {
    mini::register(components);
}
