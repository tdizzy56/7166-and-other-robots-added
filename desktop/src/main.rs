// FRS Mods desktop (prototype): the FRC REBUILT simulator in its own window, with the mods injected before the game loads.
// The window loads the real site (https://rebuilt.frsim.com), so the page origin, saved preferences and multiplayer behave as in a browser.
// The mods are the same page script the browser extension uses (resources/guard.js, copied from mods/extension by prep.js); shim.js replaces the
// extension's bridge. Nothing of the game is bundled in this app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use std::sync::Mutex;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

const SITE: &str = "https://rebuilt.frsim.com/";
const SHIM: &str = include_str!("shim.js");
const GUARD: &str = include_str!("../resources/guard.js");

// Application ID of the FRS Mods app in the Discord developer portal (public, no secret)
const DISCORD_APP: &str = "1578829690033012786";
static RPC: Mutex<Option<DiscordIpcClient>> = Mutex::new(None);

fn clean(s: &str) -> String { s.chars().filter(|c| c.is_ascii_alphanumeric() || " .-".contains(*c)).take(40).collect() }

fn presence(url: &tauri::Url) {
    let mut g = RPC.lock().unwrap();
    if url.host_str() == Some("presence-off") { if let Some(mut c) = g.take() { let _ = c.clear_activity(); let _ = c.close(); } return; }
    let (mut d, mut s) = (String::new(), String::new());
    for (k, v) in url.query_pairs() { match &*k { "d" => d = clean(&v), "s" => s = clean(&v), _ => {} } }
    if g.is_none() { if let Ok(mut c) = DiscordIpcClient::new(DISCORD_APP) { if c.connect().is_ok() { *g = Some(c); } } }   // Discord not running: quietly nothing
    if let Some(c) = g.as_mut() { if c.set_activity(activity::Activity::new().details(&d).state(&s)).is_err() { *g = None; } }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let script = format!("{}\n{}", SHIM, GUARD);
            let handle = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(SITE.parse().unwrap()))
                .title("FRS Mods")
                .inner_size(1280.0, 800.0)
                .decorations(false)
                .min_inner_size(640.0, 400.0)
                .on_navigation(move |url| {
                    if url.scheme() != "frsmods-cmd" { return true; }
                    if let Some(w) = handle.get_webview_window("main") {
                        if url.host_str().map_or(false, |h| h.starts_with("presence")) { presence(&url); return false; }
                    match url.host_str().unwrap_or("") {
                            "drag" => { let _ = w.start_dragging(); }
                            "min" => { let _ = w.minimize(); }
                            "max" => { if w.is_maximized().unwrap_or(false) { let _ = w.unmaximize(); } else { let _ = w.maximize(); } }
                            "close" => { let _ = w.close(); }
                            _ => {}
                        }
                    }
                    false
                })
                .initialization_script(&script)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running FRS Mods");
}
