use std::collections::HashMap;
use std::path::PathBuf;
use std::rc::Rc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use nsh_core::JsonValue;
use nsh_core::access::TrustedPaths;
use nsh_platform_macos::{
    AppOptions, AppView, AssetBase, Bundle, ComponentContext, Components, NativeComponent,
    objc2::{MainThreadMarker, rc::Retained},
    objc2_app_kit::NSView,
};

const BRIDGE_RPCS: &[&str] = &[
    "reveal",
    "knock.run",
    "view.declare",
    "picker.pickFiles",
    "picker.pickFolder",
    "context.selectedText",
    "context.finderItems",
    "context.frontApp",
    "context.frontWindow",
    "apps.list",
    "apps.icon",
    "secureStorage.get",
    "secureStorage.set",
    "secureStorage.delete",
    "clipboard.writeFiles",
    "screen.displays",
    "screen.cursor",
    "screen.capture",
    "screen.colorPick",
    "screen.keyboardTap",
    "screen.mouseMove",
    "screen.mouseClick",
    "screen.mouseDrag",
];

type Responder = Box<dyn FnOnce(JsonValue) + Send>;

pub struct MiniApp {
    app: Rc<AppView>,
    cx: ComponentContext,
    running: bool,
    pending: Arc<Mutex<HashMap<u64, Responder>>>,
}

impl MiniApp {
    fn new(cx: ComponentContext) -> Self {
        let mtm = MainThreadMarker::new().expect("native components are made on the main thread");
        let app = AppView::new(mtm, AppOptions { size: (480, 320), ..Default::default() });
        let host = app.host();
        let emit_cx = cx.clone();
        host.handle("result", move |call| {
            let data = call.data().clone();
            call.resolve(JsonValue::Null);
            emit_cx.emit("result", data);
        });
        let log_cx = cx.clone();
        host.handle("log", move |call| {
            let data = call.data().clone();
            call.resolve(JsonValue::Null);
            log_cx.emit("log", data);
        });
        let pending: Arc<Mutex<HashMap<u64, Responder>>> = Arc::new(Mutex::new(HashMap::new()));
        let next_id = Arc::new(AtomicU64::new(1));
        for method in BRIDGE_RPCS {
            let pending = pending.clone();
            let next_id = next_id.clone();
            let emit_cx = cx.clone();
            let method_name = *method;
            host.handle(method_name, move |call| {
                let id = next_id.fetch_add(1, Ordering::SeqCst);
                let params = call.data().clone();
                pending
                    .lock()
                    .unwrap_or_else(|error| error.into_inner())
                    .insert(id, Box::new(move |value| call.resolve(value)));
                emit_cx.emit(
                    "rpc",
                    serde_json::json!({ "id": id, "method": method_name, "params": params }),
                );
            });
        }
        MiniApp { app, cx, running: false, pending }
    }

    fn start(&mut self, config: &JsonValue) -> Result<(), String> {
        let source = config
            .get("source")
            .and_then(|v| v.as_str())
            .ok_or("缺少 source")?
            .to_owned();
        if self.running {
            self.app.stop();
        }
        self.clear_pending();
        let mut bundle = Bundle::source(source);
        if let Some(caps) = config.get("caps").and_then(|v| v.as_str()) {
            bundle = bundle.with_capabilities_json(Some(caps))?;
        }
        if let Some(id) = config.get("appId").and_then(|v| v.as_str()) {
            bundle = bundle.with_app_id(Some(id));
        }
        let mut paths = TrustedPaths::default();
        if let Some(dir) = config.get("pluginDir").and_then(|v| v.as_str()) {
            paths.plugin_dir = Some(PathBuf::from(dir));
        }
        paths.home_dir = std::env::var_os("HOME").map(PathBuf::from);
        bundle = bundle.with_system_paths(paths);
        let host = self.app.host();
        let params = config
            .get("params")
            .and_then(|v| v.as_object())
            .cloned()
            .unwrap_or_default();
        host.set_params(params);
        let base = if let Some(dir) = config.get("assetsDir").and_then(|v| v.as_str()) {
            Some(AssetBase::Directory(PathBuf::from(dir)))
        } else {
            config
                .get("assetsUrl")
                .and_then(|v| v.as_str())
                .map(|url| AssetBase::Http(url.to_owned()))
        };
        self.app.set_asset_base(base);
        self.app.load(bundle.into());
        self.running = true;
        if let Some(events) = config.get("events").and_then(|v| v.as_array()) {
            for event in events {
                let name = event.get("name").and_then(|v| v.as_str()).unwrap_or("");
                if name.is_empty() {
                    continue;
                }
                let data = event.get("data").cloned().unwrap_or(JsonValue::Null);
                let _ = host.send(name, data);
            }
        }
        Ok(())
    }

    fn clear_pending(&self) {
        self.pending
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clear();
    }

    fn stop(&mut self) {
        if self.running {
            self.app.stop();
            self.running = false;
        }
        self.clear_pending();
    }

    fn fail(&self, message: String) {
        self.cx.emit(
            "result",
            serde_json::json!({ "ok": false, "error": { "code": "failed", "message": message } }),
        );
    }
}

impl NativeComponent for MiniApp {
    fn view(&self) -> Retained<NSView> {
        self.app.view()
    }

    fn set_prop(&mut self, name: &str, value: Option<&JsonValue>) {
        if name != "config" {
            return;
        }
        match value.and_then(|v| v.as_str()) {
            Some(text) => {
                let config: JsonValue = match serde_json::from_str(text) {
                    Ok(config) => config,
                    Err(error) => {
                        self.fail(format!("config 不是合法 JSON：{error}"));
                        return;
                    }
                };
                if let Err(error) = self.start(&config) {
                    eprintln!("miniapp: start: {error}");
                    self.fail(error);
                }
            }
            None => self.stop(),
        }
    }

    fn command(&mut self, name: &str, args: &JsonValue) {
        if name == "stop" {
            self.stop();
            return;
        }
        if name == "rpc-reply" {
            let Some(id) = args.get("id").and_then(|value| value.as_u64()) else {
                return;
            };
            let reply = args.get("reply").cloned().unwrap_or(JsonValue::Null);
            let responder = self
                .pending
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .remove(&id);
            if let Some(resolve) = responder {
                resolve(reply);
            }
            return;
        }
        if name == "event" {
            let event = args.get("name").and_then(|v| v.as_str()).unwrap_or("");
            if event.is_empty() {
                return;
            }
            let data = args.get("data").cloned().unwrap_or(JsonValue::Null);
            let _ = self.app.host().send(event, data);
        }
    }
}

impl Drop for MiniApp {
    fn drop(&mut self) {
        self.app.stop();
        self.clear_pending();
    }
}

pub fn register(components: &Components) {
    components.register("plugins.miniapp", Rc::new(|cx| Box::new(MiniApp::new(cx))));
}
