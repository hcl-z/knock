use nsh_core::prelude::*;

mod apps;
mod files;
mod focus;

#[native_module("plugins-native")]
fn native(registry: &mut Registry) {
    registry.module::<apps::Apps>();
    registry.module::<files::Files>();
    registry.module::<focus::Focus>();
}

#[cfg(target_os = "macos")]
mod mini;

#[cfg(target_os = "macos")]
#[native_components(macos)]
fn components(components: &nsh_platform_macos::Components) {
    mini::register(components);
}
