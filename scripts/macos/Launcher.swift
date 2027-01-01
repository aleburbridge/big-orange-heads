import AppKit
import WebKit

@main
final class Launcher: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    private let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 1280, height: 800),
        styleMask: [.titled, .closable, .resizable, .miniaturizable],
        backing: .buffered, defer: false
    )
    private var server: Process?
    private var host: URL?
    private var building = false
    private var quitting = false
    private let checkout = URL(fileURLWithPath: Bundle.main.object(forInfoDictionaryKey: "Checkout") as! String)
    private let log = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Logs/Big Orange Heads.log")

    static func main() {
        let app = NSApplication.shared
        let launcher = Launcher()
        app.delegate = launcher
        app.setActivationPolicy(.regular)
        withExtendedLifetime(launcher) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let game = NSMenu(title: "Big Orange Heads")
        menu.addItem(withTitle: game.title, action: nil, keyEquivalent: "").submenu = game
        game.addItem(withTitle: "Relaunch Game…", action: #selector(relaunch), keyEquivalent: "r")
        game.addItem(.separator())
        game.addItem(withTitle: "Quit Big Orange Heads", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        NSApp.mainMenu = menu
        window.title = game.title
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        build()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        // Let the build finish writing dist before another launch can rebuild it.
        guard building else { return .terminateNow }
        quitting = true
        return .terminateLater
    }

    func applicationWillTerminate(_ notification: Notification) {
        stop()
    }

    @objc private func relaunch() {
        guard !building else { return }
        let alert = NSAlert()
        alert.messageText = "Rebuild and relaunch Big Orange Heads?"
        alert.informativeText = "This ends the current room. Players will need to scan the new QR code."
        alert.addButton(withTitle: "Rebuild and Relaunch")
        alert.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
        if alert.runModal() == .alertFirstButtonReturn {
            stop()
            build()
        }
    }

    private func stop() {
        window.contentView = nil
        host = nil
        if let server, server.isRunning {
            server.terminate()
            server.waitUntilExit()
        }
        server = nil
    }

    private func build() {
        let spinner = NSProgressIndicator()
        spinner.style = .spinning
        spinner.startAnimation(nil)
        let status = NSStackView(views: [spinner, NSTextField(labelWithString: "Building Big Orange Heads…")])
        status.orientation = .vertical
        let panel = NSView()
        panel.addSubview(status)
        status.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            status.centerXAnchor.constraint(equalTo: panel.centerXAnchor),
            status.centerYAnchor.constraint(equalTo: panel.centerYAnchor),
        ])
        window.contentView = panel

        // Resolve the project's normal build tools from the selected checkout.
        let builder = Process()
        builder.currentDirectoryURL = checkout
        builder.executableURL = URL(fileURLWithPath: Bundle.main.object(forInfoDictionaryKey: "Node") as! String)
        builder.environment = ["PATH": Bundle.main.object(forInfoDictionaryKey: "BuildPath") as! String]
        builder.arguments = ["--input-type=module", "-e", """
            import { buildWeb, cargo } from './scripts/toolchain.mjs'
            buildWeb()
            cargo('build')
            """]
        builder.terminationHandler = { [weak self] process in
            DispatchQueue.main.async {
                guard let self else { return }
                self.building = false
                if self.quitting {
                    NSApp.reply(toApplicationShouldTerminate: true)
                } else if process.terminationStatus == 0 {
                    self.start()
                } else {
                    self.fail("The build failed. See \(self.log.path) for details.")
                }
            }
        }
        do {
            try Data().write(to: log)
            let output = try FileHandle(forWritingTo: log)
            builder.standardOutput = output
            builder.standardError = output
            try builder.run()
            building = true
        } catch {
            fail(error.localizedDescription)
        }
    }

    private func start() {
        let process = Process()
        let output = Pipe()
        process.executableURL = checkout.appendingPathComponent("server/target/debug/orange-host")
        process.arguments = ["--http-lan", "--port", "0"]
        process.standardOutput = output
        process.terminationHandler = { [weak self] process in
            DispatchQueue.main.async {
                if self?.server === process { self?.fail("The game server stopped.") }
            }
        }
        do {
            try process.run()
        } catch {
            fail(error.localizedDescription)
            return
        }
        server = process
        // The first line announces the bound port. Use loopback for the host;
        // the server supplies its LAN address to the lobby for the QR code.
        DispatchQueue.global().async { [weak self] in
            let reader = output.fileHandleForReading
            var line = Data()
            while let byte = try? reader.read(upToCount: 1), !byte.isEmpty, byte.first != 10 {
                line.append(byte)
            }
            let address = String(decoding: line, as: UTF8.self).split(separator: " ").last
            let port = address.flatMap { URL(string: String($0))?.port }
            DispatchQueue.main.async {
                guard let self, self.server === process else { return }
                guard let port, let url = URL(string: "http://127.0.0.1:\(port)/?muted") else {
                    self.fail("The game server did not report its address.")
                    return
                }
                self.host = url
                let view = WKWebView(frame: self.window.contentView!.bounds)
                view.uiDelegate = self
                view.navigationDelegate = self
                self.window.contentView = view
                view.load(URLRequest(url: url))
            }
        }
    }

    // Play demo opens separately so the live lobby stays connected.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url, url.scheme == host?.scheme,
           url.host == host?.host, url.port == host?.port, url.query == "demo" {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if window.contentView === webView { fail(error.localizedDescription) }
    }

    private func fail(_ message: String) {
        stop()
        let alert = NSAlert()
        alert.messageText = "Big Orange Heads couldn’t open"
        alert.informativeText = message
        alert.addButton(withTitle: "Try Again")
        alert.addButton(withTitle: "Quit")
        if alert.runModal() == .alertFirstButtonReturn { build() } else { NSApp.terminate(nil) }
    }
}
