import Foundation

enum Space: String, CaseIterable {
    case demo, main

    var title: String { self == .demo ? "赛场演示沙盒" : "正式持久空间" }
    var detail: String { self == .demo ? "推荐 · 可由电脑 /demo 重置" : "独立保存，不随沙盒重置" }
}

struct CampusServer: Equatable {
    static let production = "https://tuntun.wcy0926lzy.com"
    let origin: URL
    let space: Space
    var page: URL { endpoint("/app", demoQuery: "ns") }
    var health: URL { endpoint("/api/health", demoQuery: "namespace") }

    init?(_ address: String, space: Space) {
        let input = address.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !input.contains(where: { $0.isWhitespace || $0 == "\\" }),
              var parts = URLComponents(string: input),
              let scheme = parts.scheme?.lowercased(), ["http", "https"].contains(scheme),
              let host = parts.host?.lowercased(), !host.isEmpty,
              parts.user == nil, parts.password == nil,
              parts.query == nil, parts.fragment == nil,
              ["", "/", "/app", "/app/"].contains(parts.path),
              parts.port.map({ (1...65535).contains($0) }) ?? true,
              !input.trimmingCharacters(in: CharacterSet(charactersIn: "/")).hasSuffix(":")
        else { return nil }
        if scheme == "http" {
            #if DEBUG
            guard host == "localhost" || host == "127.0.0.1" || host.hasSuffix(".local") else { return nil }
            #else
            return nil
            #endif
        }
        parts.scheme = scheme
        parts.path = ""
        guard let url = parts.url else { return nil }
        origin = url
        self.space = space
    }

    private func endpoint(_ path: String, demoQuery: String) -> URL {
        var url = origin.appendingPathComponent(path)
        if space == .demo { url.append(queryItems: [URLQueryItem(name: demoQuery, value: "demo")]) }
        return url
    }

    func permits(_ url: URL?) -> Bool {
        guard let url, let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
              url.scheme?.lowercased() == origin.scheme,
              url.host?.lowercased() == origin.host?.lowercased(),
              effectivePort(url) == effectivePort(origin),
              url.user == nil, url.password == nil,
              ["/app", "/app/", "/app/index.html"].contains(url.path) else { return false }
        let spaces = (parts.queryItems ?? []).filter { $0.name == "namespace" || $0.name == "ns" }
        return spaces.isEmpty ? space == .main : spaces.allSatisfy { $0.value == space.rawValue }
    }

    private func effectivePort(_ url: URL) -> Int {
        url.port ?? (url.scheme == "https" ? 443 : 80)
    }

    static var saved: CampusServer? {
        guard let saved = UserDefaults.standard.dictionary(forKey: "campus.connection") as? [String: String],
              let address = saved["origin"], let mode = saved["space"], let space = Space(rawValue: mode)
        else { return nil }
        return CampusServer(address, space: space)
    }

    func save() {
        UserDefaults.standard.set(["origin": origin.absoluteString, "space": space.rawValue], forKey: "campus.connection")
    }

    func check() async throws -> ModelStatus {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForResource = 8
        config.httpShouldSetCookies = false
        config.urlCache = nil
        let session = URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        var request = URLRequest(url: health, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 6)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200,
              http.url == health, data.count <= 65_536 else { throw URLError(.badServerResponse) }
        return try ModelStatus.parse(data, space: space)
    }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

enum ModelStatus: Equatable {
    case online, warming, offline, unknown

    var description: String {
        switch self {
        case .online: return "模型在线"
        case .warming: return "模型预热中"
        case .offline: return "离线规则模式"
        case .unknown: return "模型状态待确认"
        }
    }

    static func parse(_ data: Data, space: Space) throws -> ModelStatus {
        guard let response = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              response["ok"] as? Bool == true, let body = response["data"] as? [String: Any],
              body["status"] as? String == "ok", body["namespace"] as? String == space.rawValue
        else { throw URLError(.cannotParseResponse) }
        let model = body["llm"] as? [String: Any] ?? body
        switch (model["llm_status"] ?? body["llm_status"]) as? String {
        case "warming": return .warming
        case "online":
            let lastOK = model["last_ok_at"] ?? body["last_ok_at"] ?? NSNull()
            let error = model["last_error_code"] as? String
            return !(lastOK is NSNull) && error?.isEmpty != false ? .online : .unknown
        case nil: return .unknown
        default: return .offline
        }
    }
}
