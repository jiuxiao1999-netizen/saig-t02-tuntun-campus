import SwiftUI
import WebKit
import ImageIO

@MainActor
final class BrowserSession: NSObject, ObservableObject, WKNavigationDelegate {
    @Published private(set) var server = CampusServer.saved ?? CampusServer(CampusServer.production, space: .main)
    @Published private(set) var model: ModelStatus?
    @Published private(set) var webView: WKWebView?
    @Published private(set) var loading = true
    @Published private(set) var problem: String?
    @Published private(set) var notice: String?
    @Published var settings = false
    @Published var poster: PosterShare?
    let voice = SpeechInput()
    private var utterance: String?
    private var probe: Task<Void, Never>?
    private var messageTimer: Task<Void, Never>?
    private var foreground = true
    private var started = false

    func launch() {
        guard !started else { return }
        started = true
        if server == nil { settings = true } else { checkConnection() }
    }

    func setForeground(_ active: Bool) {
        guard started, active != foreground else { return }
        foreground = active
        if active {
            checkConnection()
        } else {
            probe?.cancel()
            stopVoice()
        }
    }

    func openSettings() {
        guard poster == nil else { return }
        stopVoice()
        probe?.cancel()
        webView?.endEditing(true)
        settings = true
    }

    func enter(_ newServer: CampusServer, status: ModelStatus) {
        probe?.cancel()
        server = newServer
        server?.save()
        model = status
        problem = nil
        settings = false
        loadPage()
    }

    // Let the existing EventSource reconnect and resync. Only rebuild a failed page.
    func checkConnection(heartbeat: Bool = false) {
        guard foreground, !settings, let server else { return }
        probe?.cancel()
        probe = Task { [weak self] in
            do {
                let result = try await server.check()
                guard !Task.isCancelled, let self, self.server == server else { return }
                let recovering = self.problem != nil
                self.model = result
                self.problem = nil
                guard let view = self.webView else { self.loadPage(); return }
                guard !self.loading else { return }
                view.callAsyncJavaScript("return window.tuntunResume(sync)",
                                         arguments: ["sync": !heartbeat || recovering],
                                         in: nil, in: .defaultClient) {
                    [weak self, weak view] result in
                    guard let self, let view, self.webView === view, !self.settings else { return }
                    if (try? result.get() as? Bool) != true { self.loadPage() }
                }
            } catch {
                guard !Task.isCancelled, let self, self.server == server else { return }
                self.model = nil
                self.problem = "连接中断，请检查网络和服务器地址。"
                if self.webView == nil { self.openSettings() }
            }
        }
    }

    func monitor() async {
        while !Task.isCancelled {
            try? await Task.sleep(for: .seconds(20))
            guard !Task.isCancelled else { return }
            if foreground && !settings && !loading && poster == nil { checkConnection(heartbeat: true) }
        }
    }

    func show(_ text: String) {
        messageTimer?.cancel()
        notice = text
        messageTimer = Task { [weak self] in
            try? await Task.sleep(for: .seconds(2.8))
            guard !Task.isCancelled else { return }
            self?.notice = nil
        }
    }

    private func loadPage() {
        guard let server else { return }
        discardPage()
        loading = true
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        let controller = config.userContentController
        let handler = Bridge(owner: self)
        let scripts: [(String, String, WKContentWorld)] = [
            ("NativeBridge", "campus", .defaultClient), ("Sharing", "poster", .page)
        ]
        for (resource, name, world) in scripts {
            guard let url = Bundle.main.url(forResource: resource, withExtension: "js"),
                  let source = try? String(contentsOf: url, encoding: .utf8) else {
                problem = "原生组件缺失，请重新安装豚豚。"
                openSettings()
                return
            }
            controller.addScriptMessageHandler(handler, contentWorld: world, name: name)
            controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart,
                                                   forMainFrameOnly: true, in: world))
        }
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        view.underPageBackgroundColor = UIColor(named: "Ice")
        // /app already uses viewport-fit=cover, CSS safe areas and visualViewport.
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false
        view.scrollView.keyboardDismissMode = .interactive
        view.scrollView.showsVerticalScrollIndicator = false
        let settingsTap = UITapGestureRecognizer(target: self, action: #selector(threeFingerTap))
        settingsTap.numberOfTouchesRequired = 3
        settingsTap.cancelsTouchesInView = true
        view.addGestureRecognizer(settingsTap)
        webView = view
        view.load(URLRequest(url: server.page, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15))
    }

    @objc private func threeFingerTap() { openSettings() }

    private func discardPage() {
        stopVoice()
        webView?.navigationDelegate = nil
        webView?.stopLoading()
        webView = nil
    }

    private func failed(_ view: WKWebView, _ error: Error? = nil) {
        guard view === webView, (error as? URLError)?.code != .cancelled else { return }
        discardPage()
        problem = "豚豚页面未能打开，请检查地址后重连。"
        openSettings()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let allowed = action.targetFrame?.isMainFrame == true && server?.permits(action.request.url) == true
        decisionHandler(allowed ? .allow : .cancel)
        if !allowed && action.targetFrame?.isMainFrame == true && loading { failed(webView) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let http = response.response as? HTTPURLResponse
        let allowed = response.isForMainFrame && server?.permits(http?.url) == true
            && http?.statusCode == 200 && http?.mimeType == "text/html"
        decisionHandler(allowed ? .allow : .cancel)
        if !allowed && response.isForMainFrame { failed(webView) }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        guard self.webView === webView else { return }
        stopVoice()
        loading = true
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard self.webView === webView else { return }
        loading = false
        if let model { show(model.description) }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        failed(webView, error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        failed(webView, error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard self.webView === webView else { return }
        discardPage()
        loading = true
        checkConnection()
    }

    func toggleVoice() {
        guard foreground, !settings, poster == nil, !loading,
              let view = webView, server?.permits(view.url) == true else { return }
        UIImpactFeedbackGenerator(style: .soft).impactOccurred()
        if voice.phase != .idle { voice.finish(); return }
        guard utterance == nil else { return }
        let id = UUID().uuidString
        utterance = id
        view.callAsyncJavaScript("return window.tuntunVoice.begin(id)", arguments: ["id": id],
                                 in: nil, in: .defaultClient) { [weak self, weak view] result in
            guard let self, let view, self.webView === view, self.utterance == id else { return }
            guard (try? result.get() as? Bool) == true else {
                self.utterance = nil
                self.show("请打开聊天页或先点一下输入框。")
                return
            }
            self.voice.begin { [weak self, weak view] text in
                guard let self, let view, self.utterance == id else { return }
                view.callAsyncJavaScript("return window.tuntunVoice.write(id, text)",
                                         arguments: ["id": id, "text": text],
                                         in: nil, in: .defaultClient) { [weak self] result in
                    guard let self, self.utterance == id else { return }
                    if (try? result.get() as? Bool) != true {
                        self.voice.cancel("输入框已变化，语音输入已停止。")
                    }
                }
            } stopped: { [weak self, weak view] notice in
                guard let self else { return }
                self.utterance = nil
                view?.callAsyncJavaScript("window.tuntunVoice.end(id)", arguments: ["id": id],
                                          in: nil, in: .defaultClient, completionHandler: nil)
                if let notice { self.show(notice) }
            }
        }
    }

    func stopVoice() {
        utterance = nil
        voice.cancel()
    }

    private final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
        weak var owner: BrowserSession?
        init(owner: BrowserSession) { self.owner = owner }

        func userContentController(_ userContentController: WKUserContentController,
                                   didReceive message: WKScriptMessage,
                                   replyHandler: @escaping (Any?, String?) -> Void) {
            guard let owner, owner.foreground, !owner.settings, !owner.loading,
                  let view = message.webView, view === owner.webView, message.frameInfo.isMainFrame,
                  let server = owner.server, server.permits(view.url),
                  server.permits(message.frameInfo.request.url),
                  let body = message.body as? String else {
                replyHandler(nil, "页面已切换")
                return
            }
            if message.name == "campus" {
                switch body {
                case "impact": UIImpactFeedbackGenerator(style: .light).impactOccurred()
                case "microphone": owner.toggleVoice()
                case "check": owner.checkConnection()
                case "stopVoice": owner.stopVoice()
                default: break
                }
                replyHandler(true, nil)
            } else if message.name == "poster", body.utf8.count <= 11_185_000 {
                view.evaluateJavaScript("window.takePosterGesture()", in: nil, in: .defaultClient) {
                    [weak owner, weak view] result in
                    guard let owner, let view, owner.webView === view,
                          owner.foreground, !owner.settings, !owner.loading, owner.poster == nil,
                          (try? result.get() as? Bool) == true,
                          server.permits(view.url), let image = Self.image(body) else {
                        replyHandler(nil, "请在预览中重新点按分享")
                        return
                    }
                    owner.stopVoice()
                    owner.poster = PosterShare(image: image, reply: replyHandler)
                }
            } else {
                replyHandler(nil, "图片无法分享")
            }
        }

        private static func image(_ dataURL: String) -> UIImage? {
            let prefixes = ["data:image/png;base64,", "data:image/jpeg;base64,"]
            guard let prefix = prefixes.first(where: { dataURL.hasPrefix($0) }),
                  let data = Data(base64Encoded: String(dataURL.dropFirst(prefix.count))),
                  data.count <= 8 * 1024 * 1024,
                  let source = CGImageSourceCreateWithData(data as CFData, nil),
                  let type = CGImageSourceGetType(source) as String?,
                  ["public.png", "public.jpeg"].contains(type),
                  CGImageSourceGetCount(source) == 1,
                  let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
                  let width = properties[kCGImagePropertyPixelWidth] as? Int,
                  let height = properties[kCGImagePropertyPixelHeight] as? Int,
                  (1...8192).contains(width), (1...8192).contains(height),
                  width * height <= 16_000_000,
                  let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return nil }
            return UIImage(cgImage: image)
        }
    }
}

@MainActor
final class PosterShare: Identifiable {
    let id = UUID()
    let image: UIImage
    private var reply: ((Any?, String?) -> Void)?

    init(image: UIImage, reply: @escaping (Any?, String?) -> Void) {
        self.image = image
        self.reply = reply
    }

    func complete(_ success: Bool, error: Error? = nil) {
        reply?(success ? "shared" : "cancelled", error == nil ? nil : "分享失败")
        reply = nil
    }
}
