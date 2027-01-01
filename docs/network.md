# Run a local game

Use one shared screen and 3–8 phones on the same private Wi-Fi. Extract the whole server archive and open its launcher. From source, run `npm ci`, `npm run build`, then `npm start`. The server prints the host address. Open that link on the shared screen and leave both the host tab and server running.

Each phone scans the lobby QR, enters a name and tests its seat. Check that a tap lights the correct seat before starting. A host refresh, lost host signaling socket or server shutdown ends the room. Stop the server with Ctrl+C.

## Touch and sensors

The launcher and `npm start` default to **touch on a trusted private network**. HTTP is unencrypted and exposes traffic, including seat credentials, to anyone able to inspect that connection. Do not expose the server to the internet. Motion controls require HTTPS trusted by the phones. The Join button requests sensor access. A permission grant still needs usable readings. The phone shows whether readings are active. Quiet periods leave the listener connected. Retry on the phone if needed. Without motion, Punching and Don’t Spill still accept touch. Phone Throw stays in the game and a missed attempt times out with zero.

Changing browsers cannot supply a trusted connection or missing readings. Chrome on iOS [uses WebKit](https://chromium.googlesource.com/chromium/src.git/%2B/refs/heads/main/ios/web/). Some browsers [require a user gesture](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static). Use short, gentle jabs and keep a firm grip. If iOS or the browser opens a shake menu, switch to tapping. Apple documents [Shake to Undo](https://support.apple.com/guide/iphone/adjust-how-iphone-responds-to-your-touch-iph77bcdd132/ios) under Accessibility → Touch. A reported “contact team” prompt has no matching game string. Capture the exact dialog, browser version and motion status if it recurs.

For HTTPS, run the binary from the extracted game folder with a PEM certificate chain and matching unencrypted private key. Keep the key outside `dist`. The certificate must cover the DNS name or IP on the QR code. Use a name reachable from every phone on your Wi-Fi.

```sh
./bin/orange-host --cert /path/fullchain.pem --key /path/private.key --origin https://game.example.net:8543 --open
```

On Windows, run `.\bin\orange-host.exe` with the same flags. From source, replace the binary path with `npm start --`. The bare binary defaults to temporary, self-signed HTTPS for development. Browsers can reject the certificate or limit sensors. The app does not install certificates.

| Flag | Effect |
| --- | --- |
| `--http-lan` | Serve over HTTP on all local IPv4 interfaces for touch play. |
| `--http` | Bind to loopback for local browser tests only. |
| `--port 8544` | Override the default 8543. Use 0 for a free port. |
| `--ip 192.168.1.42` | Advertise this LAN IP if a VPN or second interface confuses discovery. A loopback address also limits the listener to localhost. |
| `--origin https://game.example.net:8543` | Override the full advertised origin. Include the external port. This option only changes the generated link. |
| `--open` | Ask the OS to open the advertised address in the default browser. |

The server reads built assets from `dist/` and settings from `spec/big-orange-heads-options.json`. Rebuild after editing browser code. Settings changes take effect on the next game.

## Connection problems

- **QR code will not load.** Check the address printed by the server. A link containing 127.0.0.1 works only on the host. Check that the firewall allows TCP on the selected port for the private network, phones are using Wi-Fi, and the router permits devices to reach one another. Guest networks may block this.
- **Slow or stalled pairing.** Each phone first tries a direct WebRTC connection with ordered reliable actions and a separate fast channel for replaceable samples. If unsupported or still negotiating after 4.5 seconds, the pair switches to the private WebSocket route through the local Rust server. Connections shows the route and measured application round trip. No external relay is required. If both routes fail, check Wi-Fi and rescan in the same browser.
- **A phone drops mid-game.** A temporary WebRTC disconnect can recover. The host checks for a reply or player input every 1.5 seconds and allows 15 seconds of silence. If the host stalls for over 4.5 seconds between checks, it gives queued replies one fresh 15-second window. Further stalls only extend that window after the phone has responded. A closed channel or confirmed loss still triggers recovery immediately. Keep the shared screen open. The game pauses until the phone rejoins. Reopen the same tab or scan again in the same browser and select the saved seat. Credentials live in session storage and the most recent seat can be recovered from local storage for 24 hours. Names never reclaim seats. With storage blocked, keep the live page open for automatic recovery.

Rust keeps rooms and signaling in memory. The host browser runs the match. Each socket is bound to one room and each phone to a private seat. A new connection supersedes the previous one. Old signals and delayed socket closures cannot evict the new connection. A lagging WebSocket receiver disconnects and recovers rather than skipping reliable actions silently.

## Verification

```sh
npx playwright install chromium
npm run test:server
```

The integration test uses eight Chromium controllers on port 18544 (override with `TEST_PORT`). It checks direct and local fallback routes, private replies, stale connections, reconnect, removal and shutdown. Set the environment variable `BOH_LOCAL_ONLY=1` to repeat the full suite on HTTP with WebRTC disabled.

Repeat with 3–8 physical phones. Record each route, browser and application round trip. Test touch, permission denial, motion, backgrounding and reconnect. Film a finger touching a controller and the shared-screen response together. Multiply the frame difference by 1,000 and divide by frame rate. Compare median and 95th-percentile times with the 50 ms and 80 ms targets separately by route and player count. Browser echo timing excludes touch and display delay.
