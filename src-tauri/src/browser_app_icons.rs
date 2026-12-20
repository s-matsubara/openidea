//! Device-local icons for registered browsers, shared across desktop windows.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};

type IconResult = Arc<OnceLock<Option<String>>>;

#[derive(Default)]
struct BrowserAppIcons {
    entries: Mutex<HashMap<String, (String, IconResult)>>,
}

impl BrowserAppIcons {
    fn resolve(&self, id: &str, target: &str, render: impl FnOnce(&str) -> Option<String>) -> Option<String> {
        let result = {
            let mut entries = self.entries.lock().ok()?;
            let (previous, result) = entries.entry(id.into()).or_default();
            if previous != target {
                *previous = target.into();
                *result = IconResult::default();
            }
            Arc::clone(result)
        };
        result.get_or_init(|| render(target)).clone()
    }
}

pub(crate) fn data_url(registry: &ide_web::BrowserRegistry, id: &str) -> Option<String> {
    if !cfg!(target_os = "macos") || !id.starts_with("custom:") {
        return None;
    }
    let current_target =
        || registry.list().ok()?.into_iter().find(|entry| entry.available && entry.id == id).map(|entry| entry.path);
    let target = current_target()?;
    static ICONS: OnceLock<BrowserAppIcons> = OnceLock::new();
    let image = ICONS
        .get_or_init(BrowserAppIcons::default)
        .resolve(id, &target, |path| crate::xcode_icon::app_data_url(std::path::Path::new(path)))?;
    (current_target().as_deref() == Some(target.as_str())).then_some(image)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_no_icon_for_builtins_or_missing_registrations() {
        let profile = tempfile::tempdir().unwrap();
        let registry = ide_web::BrowserRegistry::new(profile.path());
        assert_eq!(data_url(&registry, "chrome"), None);
        assert_eq!(data_url(&registry, "custom:missing"), None);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn reads_the_icon_of_a_real_app_registered_in_an_isolated_profile() {
        let profile = tempfile::tempdir().unwrap();
        let registry = ide_web::BrowserRegistry::new(profile.path());
        registry.add(std::path::Path::new("/System/Applications/Calculator.app")).unwrap();
        let id = registry.list().unwrap().remove(0).id;
        let image = data_url(&registry, &id).unwrap();
        assert!(image.starts_with("data:image/png;base64,iVBORw0KGgo"));
        registry.remove(&id).unwrap();
        assert_eq!(data_url(&registry, &id), None);
    }

    #[test]
    fn caches_success_for_the_registration() {
        let cache = BrowserAppIcons::default();
        assert_eq!(cache.resolve("custom:one", "/A.app", |_| Some("png".into())).as_deref(), Some("png"));
        assert_eq!(cache.resolve("custom:one", "/A.app", |_| panic!("rendered twice")).as_deref(), Some("png"));
    }

    #[test]
    fn caches_failure_until_restart() {
        let cache = BrowserAppIcons::default();
        assert_eq!(cache.resolve("custom:one", "/A.app", |_| None), None);
        assert_eq!(cache.resolve("custom:one", "/A.app", |_| panic!("retried failure")), None);
        assert!(BrowserAppIcons::default().resolve("custom:one", "/A.app", |_| Some("png".into())).is_some());
    }

    #[test]
    fn a_new_target_replaces_the_old_result() {
        let cache = BrowserAppIcons::default();
        cache.resolve("custom:one", "/A.app", |_| None);
        assert_eq!(cache.resolve("custom:one", "/B.app", |_| Some("new".into())).as_deref(), Some("new"));
    }

    #[test]
    fn concurrent_requests_share_one_render() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        let calls = AtomicUsize::new(0);
        let cache = BrowserAppIcons::default();
        std::thread::scope(|scope| {
            for _ in 0..4 {
                scope.spawn(|| {
                    assert!(
                        cache
                            .resolve("custom:one", "/A.app", |_| {
                                calls.fetch_add(1, Ordering::Relaxed);
                                Some("png".into())
                            })
                            .is_some()
                    );
                });
            }
        });
        assert_eq!(calls.load(Ordering::Relaxed), 1);
    }

    #[test]
    fn independent_registrations_do_not_share_results() {
        let cache = BrowserAppIcons::default();
        cache.resolve("custom:one", "/A.app", |_| None);
        assert!(cache.resolve("custom:two", "/A.app", |_| Some("png".into())).is_some());
    }
}
