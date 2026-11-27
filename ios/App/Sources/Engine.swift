import Foundation

/// The Freeciv engine: the client on a thread of its own (it can start only once per process),
/// fed with command lines from the page and answering with JSON lines.
final class Engine {
    static let shared = Engine()

    /// Called on the main thread with the JSON lines that arrived since the last call
    var onEvents: (([String]) -> Void)?

    private let lock = NSLock()
    private var pending: [String] = []
    private var posted = false
    private var started = false

    /// Where saves and the client's options live (Freeciv's HOME)
    static var home: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("freeciv", isDirectory: true)
    }

    func start(dataDir: URL, freecivLocale: (language: String, lang: String)) {
        guard !started else { return }
        started = true
        let home = Engine.home
        try? FileManager.default.createDirectory(at: home, withIntermediateDirectories: true)
        setenv("HOME", home.path, 1)
        setenv("USER", "player", 1)
        setenv("TMPDIR", NSTemporaryDirectory(), 1)
        setenv("FREECIV_DATA_PATH", dataDir.path, 1)
        setenv("LANGUAGE", freecivLocale.language, 1)
        setenv("LANG", freecivLocale.lang + ".UTF-8", 1)
        let log = home.appendingPathComponent("client.log").path
        let thread = Thread {
            log.withCString { path in
                fcbridge_run(path) { json, len in
                    guard let json = json else { return }
                    let text = String(decoding: UnsafeRawBufferPointer(start: json, count: len), as: UTF8.self)
                    Engine.shared.receive(text)
                }
            }
        }
        thread.name = "freeciv-client"
        thread.stackSize = 32 * 1024 * 1024
        thread.start()
    }

    func send(_ line: String) {
        var bytes = Array(line.utf8)
        bytes.withUnsafeMutableBufferPointer { buf in
            buf.baseAddress!.withMemoryRebound(to: CChar.self, capacity: buf.count) { fcbridge_send($0, buf.count) }
        }
    }

    private func receive(_ json: String) {
        lock.lock()
        pending.append(json)
        let post = !posted
        posted = true
        lock.unlock()
        if post {
            DispatchQueue.main.async { self.flush() }
        }
    }

    private func flush() {
        lock.lock()
        let lines = pending
        pending.removeAll()
        posted = false
        lock.unlock()
        onEvents?(lines)
    }
}
