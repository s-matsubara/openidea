//! Web browsers: the built-in server's URLs, `/api/file` confirmations, and launching browsers.
//! The web IDE server the app starts lives here too.

use crate::state::AppState;
use ide_command::desktop_command;
use ide_core::settings::WebServerStatus;
use ide_core::{IdeError, IdeEvent, IdeResult};
use ide_host::ops::blocking;
use ide_web::{Browser, BrowserRegistry, RegisteredBrowser};
use tauri::{AppHandle, State};

/// The browsers installed on this machine.
#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub async fn web_browsers(state: State<'_, AppState>) -> IdeResult<Vec<Browser>> {
    let registry = BrowserRegistry::new(&state.data_dir);
    blocking(move || registry.installed()).await
}

#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub async fn web_browser_icon(state: State<'_, AppState>, id: String) -> IdeResult<Option<String>> {
    let registry = BrowserRegistry::new(&state.data_dir);
    blocking(move || Ok(crate::browser_app_icons::data_url(&registry, &id))).await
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

/// Opens `html`, a page that is no file (an HTTP response), in the default browser.
#[desktop_command(trust = trusted)]
#[tauri::command]
#[specta::specta]
pub async fn web_open_html(state: State<'_, AppState>, html: String) -> IdeResult<()> {
    let url = state.host.web.html_url(html).await?;
    blocking(move || ide_web::open(&url, None)).await
}

ide_command::desktop_domain!(
    web_browsers,
    web_browser_icon,
    web_browser_registrations,
    web_browser_add,
    web_browser_remove,
    web_file_api_confirm,
    web_open,
    web_open_html,
    web_serves_page,
    web_server_open,
    web_server_start,
    web_server_status,
    web_server_stop
);

/// Whether the web IDE server the app started runs, and where.
#[desktop_command(trust = always)]
#[tauri::command]
#[specta::specta]
pub fn web_server_status(state: State<'_, AppState>) -> IdeResult<WebServerStatus> {
    Ok(state.web_server.status())
}

/// Starts the web IDE server (Settings › Tools › Web Server) with a profile of its own in
/// this app's data directory.
#[desktop_command(trust = outside_restricted)]
#[tauri::command]
#[specta::specta]
pub async fn web_server_start(app: AppHandle, state: State<'_, AppState>) -> IdeResult<WebServerStatus> {
    let settings = state.host.global_settings.effective().web_server;
    let profile =
        ide_host::data_dirs::data_dir(&app.config().identifier).map_err(IdeError::invalid)?.join("web-server");
    let unpack = {
        let (app, profile) = (app.clone(), profile.clone());
        blocking(move || crate::web_server::web_dir(&profile, app.asset_resolver().iter()))
    };
    let result = match unpack.await {
        Ok(web_dir) => state.web_server.start(&settings, &profile, &web_dir).await,
        Err(error) => Err(state.web_server.fail(error)),
    };
    state.sink.emit(IdeEvent::WebServerStatusChanged);
    crate::tray::sync(&app);
    result
}

/// Stops the web IDE server.
#[desktop_command(trust = outside_restricted)]
#[tauri::command]
#[specta::specta]
pub async fn web_server_stop(app: AppHandle, state: State<'_, AppState>) -> IdeResult<()> {
    let result = state.web_server.stop().await;
    state.sink.emit(IdeEvent::WebServerStatusChanged);
    crate::tray::sync(&app);
    result
}

/// Opens the running web IDE server in a browser, signed in with this run's access token.
#[desktop_command(trust = outside_restricted)]
#[tauri::command]
#[specta::specta]
pub async fn web_server_open(state: State<'_, AppState>, browser: Option<String>) -> IdeResult<()> {
    let url = state.web_server.access_url().ok_or_else(|| IdeError::invalid("the web server is not running"))?;
    let registry = BrowserRegistry::new(&state.data_dir);
    blocking(move || registry.open(&url, browser.as_deref())).await
}
