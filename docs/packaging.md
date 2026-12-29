# Build the Rust server applications

From a clean clone, build for the current operating system and CPU in one command.

```sh
node scripts/package.mjs
```

The equivalent npm command is `npm run package:server`. The first build needs an internet connection for dependencies. Use Node.js 26 with npm, stable Rust with Cargo, and the native linker for your platform. On macOS use Xcode Command Line Tools. On Linux install a C compiler and `zip`. On Windows use the MSVC Rust toolchain with Visual Studio C++ Build Tools and PowerShell.

The script installs web dependencies with `npm ci` when absent, builds the app with Vite and the locked Rust project with Cargo in release mode, and stages the host binary, local assets, editable spec, credits and launcher. It starts the staged server in loopback mode on a temporary port, verifies the host, join page, browser code and settings over HTTP, then writes the ZIP under `release/`. When updating dependencies, run `npm ci` first.

On macOS, `node scripts/package.mjs --universal` uses rustup to install both Apple targets. It combines Intel and Apple silicon executables, verifies both architectures and applies an ad hoc signature. These builds are not notarized or signed by a verified publisher.

## GitHub Actions

The **Build Big Orange Heads** workflow runs on pushes, pull requests and manual dispatch. It builds locally on each runner, runs unit and packaging checks for every platform and checks multiplayer in Chromium on Linux. In the run summary, download the artifact for the host machine. Extract the outer Actions download and then the game ZIP if needed. Extracting the inner ZIP preserves executable permissions on Unix.

| System | Game archive | Launcher |
| --- | --- | --- |
| macOS, Intel and Apple silicon | `big-orange-heads-macos-universal.zip` | `Play Big Orange Heads.command` |
| Linux, x64 | `big-orange-heads-linux-x64.zip` | `./play.sh` |
| Windows, x64 | `big-orange-heads-windows-x64.zip` | `Play Big Orange Heads.cmd` |

Local single-architecture builds use the machine’s CPU name in the archive filename. Windows or macOS may flag unsigned downloads. Verify the archive source before launching. Running from the ZIP viewer can leave the launcher unable to find its files.

## Play

Open the launcher in the extracted folder. It starts the native Rust server in touch mode and opens the shared screen in the default browser. If a desktop browser is unavailable, open the printed address on another device. The folder runs without Node, Rust or internet access. See [network setup](network.md) for ports, private Wi-Fi, HTTPS and phone recovery.
