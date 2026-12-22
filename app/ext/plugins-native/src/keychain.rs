use nsh_core::prelude::*;

/// System keychain storage for plugin secrets.
#[module]
pub struct Keychain;

#[module]
impl Keychain {
    /// Reads a secret as JSON `{ "found": boolean, "value": string }`.
    pub async fn get(service: String, account: String) -> Result<String, JsError> {
        #[cfg(target_os = "macos")]
        {
            use security_framework::passwords::get_generic_password;
            match get_generic_password(&service, &account) {
                Ok(bytes) => {
                    let value = String::from_utf8_lossy(&bytes).into_owned();
                    Ok(serde_json::json!({ "found": true, "value": value }).to_string())
                }
                Err(error) => {
                    let code = error.code();
                    if code == -25300 {
                        Ok(serde_json::json!({ "found": false }).to_string())
                    } else {
                        Err(JsError::Error(format!("读取钥匙串失败：{error}")))
                    }
                }
            }
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = (service, account);
            Err(JsError::Error("当前平台暂不支持系统钥匙串".to_owned()))
        }
    }

    /// Writes or updates a secret.
    pub async fn set(service: String, account: String, value: String) -> Result<(), JsError> {
        #[cfg(target_os = "macos")]
        {
            use security_framework::passwords::set_generic_password;
            set_generic_password(&service, &account, value.as_bytes())
                .map_err(|error| JsError::Error(format!("写入钥匙串失败：{error}")))
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = (service, account, value);
            Err(JsError::Error("当前平台暂不支持系统钥匙串".to_owned()))
        }
    }

    /// Deletes a secret; missing entries are ignored.
    pub async fn delete(service: String, account: String) -> Result<(), JsError> {
        #[cfg(target_os = "macos")]
        {
            use security_framework::passwords::delete_generic_password;
            match delete_generic_password(&service, &account) {
                Ok(()) => Ok(()),
                Err(error) if error.code() == -25300 => Ok(()),
                Err(error) => Err(JsError::Error(format!("删除钥匙串条目失败：{error}"))),
            }
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = (service, account);
            Err(JsError::Error("当前平台暂不支持系统钥匙串".to_owned()))
        }
    }

    /// Deletes every keychain item with the given service.
    pub async fn delete_service(service: String) -> Result<(), JsError> {
        #[cfg(target_os = "macos")]
        {
            use security_framework::item::{ItemClass, ItemSearchOptions};
            let result = ItemSearchOptions::new()
                .class(ItemClass::generic_password())
                .service(&service)
                .delete();
            match result {
                Ok(()) => Ok(()),
                Err(error) if error.code() == -25300 => Ok(()),
                Err(error) => Err(JsError::Error(format!("清理钥匙串条目失败：{error}"))),
            }
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = service;
            Err(JsError::Error("当前平台暂不支持系统钥匙串".to_owned()))
        }
    }
}
