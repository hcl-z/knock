use std::path::PathBuf;
use std::rc::Rc;

use nsh_core::JsonValue;
use nsh_core::access::TrustedPaths;
use nsh_platform_macos::{
    AppOptions, AppView, Bundle, ComponentContext, Components, NativeComponent,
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
        self.app.load(bundle.into());
        self.running = true;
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

    fn command(&mut self, name: &str, _args: &JsonValue) {
        if name == "stop" {
            self.stop();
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
