mod lobby;

use axum::{
    Json, Router,
    extract::{
        State, WebSocketUpgrade,
        ws::{Message, WebSocket},
    },
    http::{HeaderMap, StatusCode, Uri, header},
    response::{IntoResponse, Response},
    routing::get,
};
use axum_server::tls_rustls::RustlsConfig;
use lobby::Lobbies;
use serde_json::json;
use std::{
    env,
    error::Error,
    net::{Ipv4Addr, SocketAddr, UdpSocket},
    path::PathBuf,
    process::Command,
    sync::{Arc, Mutex},
    time::Duration,
};
use tokio::{
    sync::broadcast,
    time::{Instant, interval, timeout},
};
use tower_http::services::{ServeDir, ServeFile};

type Rooms = Arc<Mutex<Lobbies>>;
type Result<T> = std::result::Result<T, Box<dyn Error>>;

async fn upgrade(State(rooms): State<Rooms>, headers: HeaderMap, ws: WebSocketUpgrade) -> Response {
    let host = headers.get(header::HOST).and_then(|h| h.to_str().ok());
    // Browser cross-origin WebSockets do not use ordinary CORS checks.
    if let Some(origin) = headers.get(header::ORIGIN) {
        let allowed = origin.to_str().ok().is_some_and(|url| {
            host.is_some()
                && (url
                    .strip_prefix("https://")
                    .or_else(|| url.strip_prefix("http://"))
                    == host)
        });
        if !allowed {
            return StatusCode::FORBIDDEN.into_response();
        }
    }
    ws.max_message_size(64 * 1024)
        .on_upgrade(move |socket| connection(rooms, socket))
}

async fn connection(rooms: Rooms, mut socket: WebSocket) {
    let Ok(Some(Ok(Message::Text(text)))) = timeout(Duration::from_secs(15), socket.recv()).await
    else {
        return;
    };
    let Ok(hello) = serde_json::from_str(&text) else {
        return;
    };
    // The host may receive all eight controllers' bursts before its next
    // socket flush. Allow 60 paired sample/action packets per phone.
    let capacity = if matches!(hello, lobby::Request::Host) {
        1024
    } else {
        512
    };
    let (out, mut queue) = broadcast::channel(capacity);
    let admission = rooms.lock().unwrap().enter(hello, out);
    let member = match admission {
        Ok(member) => member,
        Err(message) => {
            let _ = socket
                .send(Message::Text(
                    json!({"op":"error","message":message}).to_string().into(),
                ))
                .await;
            return;
        }
    };

    let mut ping = interval(Duration::from_secs(10));
    let mut last_seen = Instant::now();
    loop {
        let mut terminate = false;
        let message = tokio::select! {
            response = queue.recv() => {
                let Ok(value) = response else { break };
                terminate = value["op"] == "error";
                Message::Text(value.to_string().into())
            },
            _ = ping.tick() => {
                if last_seen.elapsed() > Duration::from_secs(32) { break; }
                Message::Ping(Default::default())
            },
            incoming = socket.recv() => {
                last_seen = Instant::now();
                match incoming {
                    Some(Ok(Message::Text(text))) => {
                        if let Ok(request) = serde_json::from_str(&text) {
                            rooms.lock().unwrap().forward(&member, request);
                        }
                    }
                    Some(Ok(Message::Ping(_) | Message::Pong(_))) => {},
                    _ => break,
                }
                continue;
            }
        };
        if !matches!(
            timeout(Duration::from_secs(5), socket.send(message)).await,
            Ok(Ok(()))
        ) || terminate
        {
            break;
        }
    }
    rooms.lock().unwrap().leave(member);
}

fn lan_address() -> Option<Ipv4Addr> {
    // Ask the routing table for an outbound interface. No datagrams are sent.
    let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).ok()?;
    socket.connect(("1.1.1.1", 53)).ok()?;
    match socket.local_addr().ok()? {
        SocketAddr::V4(addr) => Some(*addr.ip()),
        _ => None,
    }
}

fn public_origin(value: &str) -> Result<String> {
    let origin = value.trim_end_matches('/');
    let url: Uri = origin.parse()?;
    if !matches!(url.scheme_str(), Some("http" | "https"))
        || url.host().is_none_or(str::is_empty)
        || url.authority().is_none_or(|a| a.as_str().contains('@'))
        || url.path() != "/"
        || url.query().is_some()
        || origin.contains('#')
    {
        return Err("Use an origin like https://game.example.net:8543 without a path.".into());
    }
    Ok(origin.to_owned())
}

// A portable bundle resolves relative to its binary, never the launching shell.
// Only cargo builds use the source tree. Do not bake a developer's path into a release.
fn game_root() -> Result<PathBuf> {
    let executable = env::current_exe()?;
    let parent = executable.parent().ok_or("Missing executable directory")?;
    if parent.ends_with("bin")
        && let Some(root) = parent.parent()
    {
        return Ok(root.into());
    }
    for folder in parent.ancestors() {
        if folder.join("server/Cargo.toml").is_file() {
            return Ok(folder.into());
        }
    }
    if env::current_dir()?.join("server/Cargo.toml").is_file() {
        return Ok(env::current_dir()?);
    }
    Err("Extract the entire archive and leave orange-host in the bin directory.".into())
}

fn open_browser(url: &str) {
    #[cfg(target_os = "macos")]
    let mut cmd = Command::new("open");
    #[cfg(windows)]
    let mut cmd = {
        let mut c = Command::new("rundll32.exe");
        c.arg("url.dll,FileProtocolHandler");
        c
    };
    #[cfg(not(any(windows, target_os = "macos")))]
    let mut cmd = Command::new("xdg-open");
    if cmd.arg(url).spawn().is_err() {
        eprintln!("Open the host link above on the shared screen.");
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    let mut ip = None;
    let mut port = 8543u16;
    let mut loopback = false;
    let mut https = true;
    let mut open = false;
    let (mut cert, mut key, mut origin) = (None, None, None);
    let mut args = env::args().skip(1);
    while let Some(arg) = args.next() {
        let mut value = || {
            args.next()
                .ok_or_else(|| format!("Missing value for {arg}"))
        };
        match arg.as_str() {
            "--port" => port = value()?.parse()?,
            "--ip" => ip = Some(value()?.parse::<Ipv4Addr>()?),
            "--cert" => cert = Some(value()?),
            "--key" => key = Some(value()?),
            "--origin" => origin = Some(public_origin(&value()?)?),
            "--open" => open = true,
            "--http" | "--http-lan" => {
                https = false;
                loopback = arg == "--http";
            }
            "--help" | "-h" => {
                println!(
                    "Big Orange Heads\norange-host [--port 8543] [--ip LAN_IP] [--origin URL] [--open]\n  --http                      Local browser tests only\n  --http-lan                  Touch controls on trusted private Wi-Fi\n  --cert CERT.pem --key KEY.pem    Trusted HTTPS for motion and microphone\n  No mode flag                Temporary self-signed HTTPS for testing"
                );
                return Ok(());
            }
            _ => return Err(format!("Unknown option {arg}. Try --help.").into()),
        }
    }
    if !https && (cert.is_some() || key.is_some()) {
        return Err("Cannot use TLS files in HTTP mode.".into());
    }
    let address = if loopback {
        Ipv4Addr::LOCALHOST
    } else {
        ip.or_else(lan_address).unwrap_or(Ipv4Addr::LOCALHOST)
    };
    let listen = SocketAddr::from((
        if loopback || ip.is_some_and(|addr| addr.is_loopback()) {
            Ipv4Addr::LOCALHOST
        } else {
            Ipv4Addr::UNSPECIFIED
        },
        port,
    ));
    let listener = std::net::TcpListener::bind(listen)
        .map_err(|e| format!("Cannot listen on {listen}: {e}. Try --port 8544."))?;
    listener.set_nonblocking(true)?;
    let port = listener.local_addr()?.port();
    let scheme = if https { "https" } else { "http" };
    let origin = origin.unwrap_or_else(|| format!("{scheme}://{address}:{port}"));
    let root = game_root()?;
    let dist = root.join("dist");
    let index = dist.join("index.html");
    let options = root.join("spec/big-orange-heads-options.json");
    if !index.is_file() || !options.is_file() {
        if root.join("bin").is_dir() {
            return Err("Missing dist or spec. Extract the entire game archive together.".into());
        }
        eprintln!(
            "Missing browser files. Run npm run build in the project directory before playing."
        );
    }
    let config = json!({"origin": origin});
    let app = Router::new()
        .route("/ws", get(upgrade))
        .route(
            "/config.json",
            get(async move || ([(header::CACHE_CONTROL, "no-store")], Json(config))),
        )
        .route_service("/big-orange-heads-options.json", ServeFile::new(options))
        .route_service("/join/{room}", ServeFile::new(index.clone()))
        .route_service("/join/{room}/", ServeFile::new(index))
        .fallback_service(ServeDir::new(dist))
        .layer(axum::middleware::map_response(
            |mut response: Response| async move {
                let h = response.headers_mut();
                h.entry(header::CACHE_CONTROL)
                    .or_insert("no-cache".parse().unwrap());
                h.insert(header::X_CONTENT_TYPE_OPTIONS, "nosniff".parse().unwrap());
                h.insert(header::X_FRAME_OPTIONS, "DENY".parse().unwrap());
                h.insert(header::REFERRER_POLICY, "no-referrer".parse().unwrap());
                response
            },
        ))
        .with_state(Rooms::default());

    let tls = if https {
        Some(match (cert, key) {
            (Some(cert), Some(key)) => RustlsConfig::from_pem_file(cert, key).await?,
            (None, None) => {
                eprintln!(
                    "Temporary self-signed certificate. Use --cert and --key for trusted device access."
                );
                let generated = rcgen::generate_simple_self_signed(vec![
                    "localhost".into(),
                    "127.0.0.1".into(),
                    address.to_string(),
                ])?;
                RustlsConfig::from_pem(
                    generated.cert.pem().into_bytes(),
                    generated.signing_key.serialize_pem().into_bytes(),
                )
                .await?
            }
            _ => return Err("Use --cert and --key together.".into()),
        })
    } else {
        if !loopback {
            eprintln!("Touch mode uses unencrypted HTTP. Only play on trusted private Wi-Fi.");
        }
        None
    };

    println!("Big Orange Heads  {origin}");
    if address.is_loopback() {
        println!("Local browser testing only. Connect to Wi-Fi for phone play.");
    } else {
        println!("Open this address on the shared screen. Scan the lobby QR on the same Wi-Fi.");
    }
    println!("Keep this window open. Press Ctrl+C here to stop the server.");
    if open {
        open_browser(&origin);
    }
    if let Some(tls) = tls {
        axum_server::from_tcp_rustls(listener, tls)?
            .serve(app.into_make_service())
            .await?;
    } else {
        axum::serve(tokio::net::TcpListener::from_std(listener)?, app).await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn qr_origin_only_accepts_http_origins() {
        assert_eq!(
            public_origin("https://game.local:8543/").unwrap(),
            "https://game.local:8543"
        );
        for url in [
            "file:///tmp",
            "http://guest@host",
            "https://localhost/join",
            "http://a/?bad=1",
            "bad",
        ] {
            assert!(public_origin(url).is_err(), "{url}");
        }
    }
}
