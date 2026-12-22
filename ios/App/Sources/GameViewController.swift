import OSLog
import UIKit
import WebKit

private let pageLog = Logger(subsystem: Bundle.main.bundleIdentifier ?? "app", category: "page")

/// Shows the phone interface (design/prototype.html with native.js) and connects it to the engine.
/// The page talks to window.FreecivBridge, which on Android is a Java object; here a small script
/// stands in for it: send() posts to this controller, take() reads what the engine delivered.
final class GameViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate {
    private var web: WKWebView!
    private let lang = Language.pick()
    private var pageReady = false
    private var held: [String] = []

    private var uiDir: URL { Bundle.main.resourceURL!.appendingPathComponent("ui", isDirectory: true) }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        UIDevice.current.userInterfaceIdiom == .pad ? .all : .portrait
    }

    /// "ios|<version>|store, testflight or debug", for the anonymous statistics (design/stats.js)
    private static var appInfo: String {
        let version = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "0"
        #if DEBUG
        let from = "debug"
        #else
        let from = Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt" ? "testflight" : "store"
        #endif
        return "ios|\(version)|\(from)"
    }

    override func loadView() {
        let config = WKWebViewConfiguration()
        let content = WKUserContentController()
        let shim = """
        window.__fcq = [];
        window.FreecivBridge = {
          send: l => webkit.messageHandlers.fc.postMessage(String(l)),
          take: () => { const s = window.__fcq.join('\\n'); window.__fcq = []; return s; },
          lang: () => '\(lang)',
          app: () => '\(Self.appInfo)',
          setLang: c => webkit.messageHandlers.fcLang.postMessage(String(c)),
          dataUrl: () => 'freeciv',
          store: (cmd, arg) => webkit.messageHandlers.fcStore.postMessage({ cmd: String(cmd), arg: String(arg || '') }),
          openUrl: u => webkit.messageHandlers.fcStore.postMessage({ cmd: 'open', arg: String(u) })
        };
        window.__fcIn = a => { for (const x of a) window.__fcq.push(x); if (window.FCpump) FCpump(); };
        (() => {
          // The page's errors go to the system log (Console.app, `log stream`), as Android's WebView does with logcat
          const post = (k, a) => { try { webkit.messageHandlers.fcLog.postMessage(k + ' ' + a.map(x => x && x.stack ? x.message + ' ' + x.stack : String(x)).join(' ')); } catch (e) {} };
          const err = console.error.bind(console), warn = console.warn.bind(console);
          console.error = (...a) => { post('error', a); err(...a); };
          console.warn = (...a) => { post('warn', a); warn(...a); };
          window.addEventListener('error', e => post('uncaught', [e.message, (e.filename || '') + ':' + e.lineno]));
          window.addEventListener('unhandledrejection', e => post('rejection', [e.reason]));
        })();
        """
        content.addUserScript(WKUserScript(source: shim, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.add(WeakHandler(self), name: "fc")
        content.add(WeakHandler(self), name: "fcLang")
        content.add(WeakHandler(self), name: "fcLog")
        content.add(WeakHandler(self), name: "fcStore")
        config.userContentController = content
        config.mediaTypesRequiringUserActionForPlayback = .all
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0x16 / 255, green: 0x24 / 255, blue: 0x2E / 255, alpha: 1)
        web.scrollView.backgroundColor = web.backgroundColor
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.scrollView.isScrollEnabled = false
        if #available(iOS 16.4, *) {
            #if DEBUG
            web.isInspectable = true
            #endif
        }
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        Engine.shared.onEvents = { [weak self] lines in self?.deliver(lines) }
        Store.shared.send = { [weak self] m in self?.toStore(m) }
        Ads.shared.send = { [weak self] m in self?.toStore(m) }
        Ads.shared.host = self
        Engine.shared.start(dataDir: uiDir.appendingPathComponent("freeciv", isDirectory: true),
                            freecivLocale: Language.freecivLocale(lang))
        var page = URLComponents(url: uiDir.appendingPathComponent("index.html"), resolvingAgainstBaseURL: false)!
        page.queryItems = [URLQueryItem(name: "lang", value: lang)]
        web.loadFileURL(page.url!, allowingReadAccessTo: uiDir)
        #if DEBUG
        startDebugEval()
        #endif
    }

    #if DEBUG
    /// Test scripts on the Mac write JavaScript to <HOME>/eval.js; it runs in the page (await allowed,
    /// `return` gives the result) and the result lands in <HOME>/eval.out. Debug builds only.
    private func startDebugEval() {
        let input = Engine.home.appendingPathComponent("eval.js"), output = Engine.home.appendingPathComponent("eval.out")
        Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
            guard let self = self, self.pageReady, let code = try? String(contentsOf: input, encoding: .utf8) else { return }
            try? FileManager.default.removeItem(at: input)
            self.web.callAsyncJavaScript("try { const r = await (async () => { \(code) })(); return JSON.stringify(r === undefined ? null : r); } catch (e) { return 'ERROR ' + e + ' ' + (e.stack || ''); }",
                                         arguments: [:], in: nil, in: .page) { result in
                let text: String
                switch result {
                case .success(let value): text = (value as? String) ?? "\(value)"
                case .failure(let error): text = "FAILED \(error)"
                }
                try? text.write(to: output, atomically: true, encoding: .utf8)
            }
        }
    }
    #endif

    /// Engine events reach the page once it has loaded; until then they wait here
    private func deliver(_ lines: [String]) {
        guard pageReady else { held.append(contentsOf: lines); return }
        guard let data = try? JSONSerialization.data(withJSONObject: lines),
              let array = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.__fcIn(\(array))", completionHandler: nil)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        let lines = held
        held.removeAll()
        if !lines.isEmpty { deliver(lines) }
        let messages = heldStore
        heldStore.removeAll()
        messages.forEach(toStore)
    }

    private var heldStore: [[String: Any]] = []

    /// Purchases and ads answer the page through window.__fcStore (design/store.js)
    private func toStore(_ m: [String: Any]) {
        guard pageReady else { heldStore.append(m); return }
        guard let data = try? JSONSerialization.data(withJSONObject: m), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.__fcStore && window.__fcStore(\(json))", completionHandler: nil)
    }

    private func fromStore(_ body: Any) {
        guard let m = body as? [String: Any], let cmd = m["cmd"] as? String else { return }
        let arg = m["arg"] as? String ?? ""
        let scene = view.window?.windowScene
        switch cmd {
        case "hello": Task { await Store.shared.hello() }
        case "buy": Task { await Store.shared.buy(arg) }
        case "restore": Task { await Store.shared.restore() }
        case "prepareAds": Ads.shared.prepare()
        case "showAd": Ads.shared.show()
        case "privacy": Ads.shared.privacyOptions()
        case "review": Store.shared.requestReview(in: scene)
        case "rate": Store.shared.openWriteReview(in: scene)
        case "open":
            // Only web addresses, opened in the system browser
            if let url = URL(string: arg), url.scheme == "https" { UIApplication.shared.open(url) }
        default: break
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // The page never leaves itself
        decisionHandler(navigationAction.navigationType == .other && navigationAction.request.url?.isFileURL == true ? .allow : .cancel)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "fcStore" { fromStore(message.body); return }
        guard let text = message.body as? String else { return }
        switch message.name {
        case "fc":
            Engine.shared.send(text)
        case "fcLang":
            changeLanguage(text)
        case "fcLog":
            pageLog.error("\(text, privacy: .public)")
        default:
            break
        }
    }

    /// The engine picks its language once per process and iOS apps do not restart themselves,
    /// so the new language is stored and takes effect at the next start.
    private func changeLanguage(_ code: String) {
        guard Language.all.contains(code), code != lang else { return }
        Language.store(code)
        let alert = UIAlertController(title: nil, message: Restart.message(code), preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }
}

/// WKUserContentController keeps its handlers alive; this keeps the controller out of that cycle
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.userContentController(c, didReceive: m)
    }
}

/// "Restart the app" in the language just chosen
enum Restart {
    static func message(_ code: String) -> String {
        switch code {
        case "ru": return "Язык сменится после перезапуска приложения."
        case "de": return "Die Sprache wechselt nach einem Neustart der App."
        case "fr": return "La langue changera au prochain démarrage de l’app."
        case "es": return "El idioma cambiará al reiniciar la app."
        case "pt": return "O idioma mudará ao reiniciar o app."
        case "it": return "La lingua cambierà al riavvio dell’app."
        case "pl": return "Język zmieni się po ponownym uruchomieniu aplikacji."
        case "uk": return "Мова зміниться після перезапуску застосунку."
        case "tr": return "Dil, uygulama yeniden başlatıldığında değişecek."
        case "id": return "Bahasa akan berubah setelah aplikasi dibuka ulang."
        case "ja": return "アプリを再起動すると言語が切り替わります。"
        case "ko": return "앱을 다시 시작하면 언어가 바뀝니다."
        case "zh": return "重新启动应用后将切换语言。"
        default: return "The language changes when you restart the app."
        }
    }
}
