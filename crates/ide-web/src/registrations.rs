//! Device-local browser registrations. Never read from project or synced settings.
use crate::{Browser, browsers};
use ide_core::{IdeError, IdeResult};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static WRITE: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct RegisteredBrowser {
    pub id: String,
    pub name: String,
    pub path: String,
    #[serde(default)]
    pub available: bool,
}

pub struct BrowserRegistry(PathBuf);

impl BrowserRegistry {
    pub fn new(data_dir: &Path) -> Self {
        Self(data_dir.join("local-browsers.json"))
    }

    pub fn list(&self) -> IdeResult<Vec<RegisteredBrowser>> {
        let mut entries: Vec<RegisteredBrowser> = match std::fs::read(&self.0) {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| IdeError::invalid(e.to_string()))?,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => vec![],
            Err(e) => return Err(IdeError::unavailable(e.to_string())),
        };
        for entry in &mut entries {
            entry.available = app_name(Path::new(&entry.path)).is_ok();
        }
        Ok(entries)
    }

    fn save(&self, entries: &[RegisteredBrowser]) -> IdeResult<()> {
        let bytes = serde_json::to_vec_pretty(entries).map_err(|e| IdeError::internal(e.to_string()))?;
        let temp = self.0.with_extension("json.tmp");
        std::fs::write(&temp, bytes)
            .and_then(|_| std::fs::rename(&temp, &self.0))
            .map_err(|e| IdeError::unavailable(e.to_string()))
    }

    /// Called only with the desktop's native application chooser result.
    pub fn add(&self, path: &Path) -> IdeResult<()> {
        let name = app_name(path)?;
        let path = path.canonicalize().map_err(|e| IdeError::unavailable(e.to_string()))?;
        let _lock = WRITE.lock().map_err(|e| IdeError::internal(e.to_string()))?;
        let mut entries = self.list()?;
        let path = path.to_string_lossy().into_owned();
        if !entries.iter().any(|e| e.path == path) {
            entries.push(RegisteredBrowser {
                id: format!("custom:{}", uuid::Uuid::new_v4()),
                name,
                path,
                available: true,
            });
            self.save(&entries)?;
        }
        Ok(())
    }

    pub fn remove(&self, id: &str) -> IdeResult<()> {
        let _lock = WRITE.lock().map_err(|e| IdeError::internal(e.to_string()))?;
        let mut entries = self.list()?;
        entries.retain(|e| e.id != id);
        self.save(&entries)
    }

    pub fn installed(&self) -> IdeResult<Vec<Browser>> {
        let mut result = browsers::installed();
        match self.list() {
            Ok(entries) => {
                // Custom apps launch by registration ID on the desktop, never as debugger executables.
                result.extend(entries.into_iter().filter(|e| e.available).map(|e| Browser {
                    id: e.id,
                    name: e.name,
                    executable: None,
                }))
            }
            Err(error) => tracing::warn!(%error, "cannot load additional browsers"),
        }
        Ok(result)
    }

    pub fn open(&self, url: &str, id: Option<&str>) -> IdeResult<()> {
        match id.filter(|id| id.starts_with("custom:")) {
            None => browsers::open(url, id),
            Some(id) => {
                let entry = self
                    .list()?
                    .into_iter()
                    .find(|e| e.id == id)
                    .ok_or_else(|| IdeError::invalid("unknown registered browser"))?;
                if !entry.available {
                    return Err(IdeError::unavailable(
                        "Browser moved or uninstalled. Remove it and add it again in Settings > Browsers.",
                    ));
                }
                #[cfg(target_os = "macos")]
                {
                    browsers::open_app(url, Some(Path::new(&entry.path)))
                }
                #[cfg(not(target_os = "macos"))]
                {
                    let _ = url;
                    Err(IdeError::unavailable("Additional browsers are supported on macOS only"))
                }
            }
        }
    }
}

fn app_name(path: &Path) -> IdeResult<String> {
    if !path.is_absolute() || path.extension().is_none_or(|e| e != "app") || !path.is_dir() {
        return Err(IdeError::invalid("Select an installed macOS browser application (.app)"));
    }
    let info = plist::Value::from_file(path.join("Contents/Info.plist"))
        .map_err(|_| IdeError::invalid("Invalid application bundle"))?;
    let dict = info.as_dictionary().ok_or_else(|| IdeError::invalid("Invalid application bundle"))?;
    if dict.get("CFBundlePackageType").and_then(|v| v.as_string()) != Some("APPL") {
        return Err(IdeError::invalid("Select an application bundle"));
    }
    let executable = dict.get("CFBundleExecutable").and_then(|v| v.as_string()).unwrap_or("");
    if executable.is_empty()
        || Path::new(executable).components().count() != 1
        || !path.join("Contents/MacOS").join(executable).is_file()
    {
        return Err(IdeError::invalid("Application executable is missing"));
    }
    Ok(dict
        .get("CFBundleDisplayName")
        .or_else(|| dict.get("CFBundleName"))
        .and_then(|v| v.as_string())
        .filter(|name| !name.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| path.file_stem().unwrap_or_default().to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn app(root: &Path) -> PathBuf {
        let app = root.join("Dia.app");
        std::fs::create_dir_all(app.join("Contents/MacOS")).unwrap();
        std::fs::write(app.join("Contents/MacOS/Dia"), b"fixture").unwrap();
        std::fs::write(app.join("Contents/Info.plist"), br#"<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleName</key><string>Dia</string><key>CFBundleExecutable</key><string>Dia</string></dict></plist>"#).unwrap();
        app
    }
    #[test]
    fn registration_survives_restart_and_handles_removal_and_missing_apps() {
        let dir = tempfile::tempdir().unwrap();
        let path = app(dir.path());
        let registry = BrowserRegistry::new(dir.path());
        registry.add(&path).unwrap();
        registry.add(&path).unwrap();
        let restarted = BrowserRegistry::new(dir.path());
        let entries = restarted.list().unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0].name, "Dia");
        assert!(restarted.installed().unwrap().iter().any(|b| b.id == entries[0].id));
        assert!(restarted.open("javascript:alert(1)", Some(&entries[0].id)).is_err());
        std::fs::rename(&path, dir.path().join("Moved.app")).unwrap();
        assert!(!restarted.list().unwrap()[0].available);
        assert!(!restarted.installed().unwrap().iter().any(|b| b.id == entries[0].id));
        assert!(restarted.open("https://example.com/", Some(&entries[0].id)).is_err());
        restarted.remove(&entries[0].id).unwrap();
        assert!(BrowserRegistry::new(dir.path()).list().unwrap().is_empty());
        assert!(restarted.open("https://example.com/", Some(&entries[0].id)).is_err());
        assert_eq!(restarted.installed().unwrap(), browsers::installed());
    }
    #[test]
    fn rejects_commands_and_corrupt_registry_without_overwriting_it() {
        let dir = tempfile::tempdir().unwrap();
        let registry = BrowserRegistry::new(dir.path());
        assert!(registry.add(Path::new("sh -c evil")).is_err());
        assert!(registry.add(dir.path()).is_err());
        std::fs::write(&registry.0, b"invalid").unwrap();
        assert!(registry.add(&app(dir.path())).is_err());
        assert_eq!(std::fs::read(&registry.0).unwrap(), b"invalid");
        assert_eq!(registry.installed().unwrap(), browsers::installed());
    }
}
