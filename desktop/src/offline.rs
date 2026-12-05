// Offline-first for the Windows app: while online, the game's files are copied to disk in the background (a second download by this app, the page is
// never touched); when the app starts with no connection, requests to the game's address are answered from that copy so single-player still runs.
// The copy lives in the user's local app data. It is the user's own cache of the game, never part of the app or its releases.
use std::{collections::hash_map::DefaultHasher, hash::{Hash, Hasher}, io::Read, net::{TcpStream, ToSocketAddrs}, path::PathBuf, sync::{mpsc, Arc}, time::Duration};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, WebResourceRequestedEventHandler, take_pwstr};
use windows::{core::{w, Interface, PWSTR}, Win32::UI::Shell::SHCreateMemStream};

const ORIGIN: &str = "https://rebuilt.frsim.com";

fn stem(dir: &PathBuf, url: &str) -> PathBuf { let mut h = DefaultHasher::new(); url.hash(&mut h); dir.join(format!("{:016x}", h.finish())) }

fn online() -> bool {
    ("rebuilt.frsim.com", 443).to_socket_addrs().ok().and_then(|mut a| a.next()).map_or(false, |a| TcpStream::connect_timeout(&a, Duration::from_secs(3)).is_ok())
}

fn log(m: &str) { if std::env::var("FRSMODS_DEBUG").is_ok() { use std::io::Write; if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(std::env::temp_dir().join("frsmods-offline.log")) { let _ = writeln!(f, "{m}"); } } }

fn wanted(path: &str) -> bool { !(path.starts_with("/api/") || path.starts_with("/_next/data/") || path.starts_with("/cdn-cgi/") || path == "/geo") }

pub fn setup(win: &tauri::WebviewWindow) {
    let dir = std::env::var("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(|_| std::env::temp_dir()).join("FRS Mods").join("cache");
    let _ = std::fs::create_dir_all(&dir);
    let is_online = std::env::var("FRSMODS_FORCE_OFFLINE").is_err() && online();   // the variable lets tests pretend there is no connection
    let (tx, rx) = mpsc::channel::<String>();
    let wdir = dir.clone();
    std::thread::spawn(move || {
        while let Ok(url) = rx.recv() {
            let st = stem(&wdir, &url);
            if url.contains("/_next/static/") && st.with_extension("bin").exists() { continue; }   // content-hashed files never change
            if let Ok(resp) = ureq::get(&url).call() {
                let ty = resp.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("application/octet-stream").to_string();
                let mut body = Vec::new();
                if resp.into_body().into_reader().take(80 * 1024 * 1024).read_to_end(&mut body).is_ok() && !body.is_empty() {
                    let _ = std::fs::write(st.with_extension("type"), ty); let _ = std::fs::write(st.with_extension("bin"), body);
                }
            }
        }
    });
    let tx = Arc::new(std::sync::Mutex::new(tx));
    let _ = win.with_webview(move |wv| unsafe {
        let core = match wv.controller().CoreWebView2() { Ok(c) => c, Err(e) => { log(&format!("core: {e}")); return } };
        let env = match core.cast::<ICoreWebView2_2>().and_then(|c| c.Environment()) { Ok(e) => e, Err(e) => { log(&format!("env: {e}")); return } };
        log(&format!("hooked, online={}", is_online));
        let _ = core.AddWebResourceRequestedFilter(w!("https://rebuilt.frsim.com/*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
        let handler = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let req = args.Request()?;
            let mut m = PWSTR::null(); req.Method(&mut m)?; let method = take_pwstr(m);
            let mut u = PWSTR::null(); req.Uri(&mut u)?; let url = take_pwstr(u);
            if method != "GET" || !url.starts_with(ORIGIN) { return Ok(()); }
            let path = url[ORIGIN.len()..].split('?').next().unwrap_or("").to_string();
            if !wanted(&path) { return Ok(()); }
            let url = if path == "/version" { format!("{ORIGIN}/version") } else { url };   // the game adds a cache-buster; one stored copy is enough
            if is_online { let _ = tx.lock().unwrap().send(url); return Ok(()); }   // online: the page loads normally, we copy the file for later
            let st = stem(&dir, &url);
            log(&format!("offline get {} cached={}", url, st.with_extension("bin").exists()));
            if let (Ok(body), Ok(ty)) = (std::fs::read(st.with_extension("bin")), std::fs::read_to_string(st.with_extension("type"))) {
                if let Some(stream) = SHCreateMemStream(Some(&body)) {
                    let headers = windows::core::HSTRING::from(format!("Content-Type: {}\r\nAccess-Control-Allow-Origin: *", ty));
                    let resp = env.CreateWebResourceResponse(&stream, 200, w!("OK"), &headers)?;
                    args.SetResponse(&resp)?;
                }
            }
            Ok(())
        }));
        let mut token = 0i64;
        let _ = core.add_WebResourceRequested(&handler, &mut token);
    });
}
