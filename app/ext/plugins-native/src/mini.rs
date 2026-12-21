use std::path::PathBuf;
use std::rc::Rc;

use nsh_core::JsonValue;
use nsh_core::access::TrustedPaths;
use nsh_platform_macos::{
    AppOptions, AppView, AssetBase, Bundle, ComponentContext, Components, NativeComponent,
    objc2::{MainThreadMarker, rc::Retained},
    objc2_app_kit::NSView,
};

pub struct MiniApp {
    app: Rc<AppView>,
    cx: ComponentContext,
    running: bool,
}

impl MiniApp {
    fn new(cx: ComponentContext) -> Self {
        let mtm = MainThreadMarker::new().expect("native components are made on the main thread");
        let app = AppView::new(mtm, AppOptions { size: (480, 320), ..Default::default() });
        let host = app.host();
        host.handle("reveal", |call| {
            let path = call.data().get("path").and_then(|v| v.as_str()).map(str::to_owned);
            match path {
                Some(path) => match std::process::Command::new("open").arg("-R").arg(&path).spawn() {
                    Ok(_) => call.resolve(JsonValue::Null),
                    Err(error) => call.reject(format!("无法打开 Finder：{error}")),
                },
                None => call.reject("缺少 path"),
            }
        });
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
        MiniApp { app, cx, running: false }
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
        let mut bundle = Bundle::source(source);
        if let Some(caps) = config.get("caps").and_then(|v| v.as_str()) {
            bundle = bundle.with_capabilities_json(Some(caps))?;
        }
        if let Some(id) = config.get("appId").and_then(|v| v.as_str()) {
            bundle = bundle.with_app_id(Some(id));
        }
        if let Some(dir) = config.get("pluginDir").and_then(|v| v.as_str()) {
            let mut paths = TrustedPaths::default();
            paths.plugin_dir = Some(PathBuf::from(dir));
            bundle = bundle.with_system_paths(paths);
        }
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

    fn stop(&mut self) {
        if self.running {
            self.app.stop();
            self.running = false;
        }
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
    }
}

pub fn register(components: &Components) {
    components.register("plugins.miniapp", Rc::new(|cx| Box::new(MiniApp::new(cx))));
}
