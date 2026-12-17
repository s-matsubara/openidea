//! Web browsers: the built-in server's URLs, `/api/file` confirmations, and launching browsers.

use crate::state::AppState;
use ide_command::desktop_command;
use ide_core::{IdeEvent, IdeResult};
use ide_host::ops::blocking;
use ide_web::{Browser, BrowserRegistry, RegisteredBrowser};
use tauri::State;

/// The browsers installed on this machine.
#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub async fn web_browsers(state: State<'_, AppState>) -> IdeResult<Vec<Browser>> {
    let registry = BrowserRegistry::new(&state.data_dir);
    blocking(move || registry.installed()).await
}

/// Answers an `IdeEvent::FileApiConfirm` prompt (`allowed`: true to open, false to cancel).
#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub fn web_file_api_confirm(state: State<'_, AppState>, id: u64, allowed: bool) {
    state.built_in_server.answer_confirm(id, allowed);
    state.sink.emit(IdeEvent::FileApiConfirmDone { id });
}

/// Whether `url` (a server on this machine) answers with an HTML document, i.e. has a page to open.
#[desktop_command(trust = trusted)]
#[tauri::command]
#[specta::specta]
pub async fn web_serves_page(url: String) -> IdeResult<bool> {
    Ok(ide_host::ops::web::serves_page(&url).await)
}

/// Opens `url` in `browser` (an id from `web_browsers`), or the default browser.
#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub async fn web_open(state: State<'_, AppState>, url: String, browser: Option<String>) -> IdeResult<()> {
    let registry = BrowserRegistry::new(&state.data_dir);
    blocking(move || registry.open(&url, browser.as_deref())).await
}

#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub async fn web_browser_registrations(state: State<'_, AppState>) -> IdeResult<Vec<RegisteredBrowser>> {
    let registry = BrowserRegistry::new(&state.data_dir);
    blocking(move || registry.list()).await
}

#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub async fn web_browser_add(state: State<'_, AppState>) -> IdeResult<()> {
    use tauri_plugin_dialog::DialogExt;
    if !cfg!(target_os = "macos") {
        return Err(ide_core::IdeError::unavailable("Additional browsers are supported on macOS only"));
    }
    let app = state.app.clone();
    let registry = BrowserRegistry::new(&state.data_dir);
    blocking(move || {
        if let Some(path) =
            app.dialog().file().set_directory("/Applications").add_filter("Applications", &["app"]).blocking_pick_file()
        {
            let path = path.into_path().map_err(|e| ide_core::IdeError::invalid(e.to_string()))?;
            registry.add(&path)?;
        }
        Ok(())
    })
    .await
}

#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub async fn web_browser_remove(state: State<'_, AppState>, id: String) -> IdeResult<()> {
    let registry = BrowserRegistry::new(&state.data_dir);
    blocking(move || registry.remove(&id)).await
}

ide_command::desktop_domain!(
    web_browsers,
    web_browser_registrations,
    web_browser_add,
    web_browser_remove,
    web_file_api_confirm,
    web_open,
    web_serves_page
);
