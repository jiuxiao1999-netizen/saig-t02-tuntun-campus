import SwiftUI

enum Ice {
    static let ink = Color(red: 0.09, green: 0.18, blue: 0.34)
    static let slate = Color(red: 0.26, green: 0.36, blue: 0.50)
    static let blue = Color(red: 0.07, green: 0.31, blue: 0.90)
    static let sky = LinearGradient(colors: [Color("Ice"), Color(red: 0.933, green: 0.965, blue: 1)],
                                    startPoint: .topLeading, endPoint: .bottomTrailing)
}

struct ConnectionSheet: View {
    @ObservedObject var session: BrowserSession
    @State private var address: String
    @State private var mode: Space
    @State private var test: Task<Void, Never>?
    @State private var result: ModelStatus?
    @State private var issue: String?
    @FocusState private var editing: Bool

    init(session: BrowserSession) {
        self.session = session
        _address = State(initialValue: session.server?.origin.absoluteString ?? CampusServer.production)
        _mode = State(initialValue: session.server?.space ?? .main)
        _result = State(initialValue: session.model)
        _issue = State(initialValue: session.problem)
    }

    var body: some View {
        ZStack {
            Ice.sky.ignoresSafeArea()
            ScrollView {
                VStack(spacing: 20) {
                    HStack {
                        Label("服务器连接设置", systemImage: "network")
                            .font(.subheadline.weight(.semibold)).foregroundStyle(Ice.slate)
                        Spacer()
                        if session.webView != nil {
                            Button { session.settings = false } label: {
                                Image(systemName: "xmark.circle.fill").font(.title2)
                                    .foregroundStyle(Ice.slate.opacity(0.75))
                                    .frame(width: 44, height: 44)
                            }
                            .accessibilityLabel("返回豚豚")
                            .disabled(test != nil)
                        }
                    }
                    VStack(spacing: 7) {
                        if !editing {
                            Image("Hero").resizable().scaledToFit().frame(height: 128)
                                .accessibilityHidden(true)
                        }
                        Text("你好，我是豚豚").font(.system(.title, design: .rounded, weight: .bold))
                        Text("连接你的校园互助空间").font(.subheadline).foregroundStyle(Ice.slate)
                    }
                    addressField
                    VStack(spacing: 10) {
                        ForEach(Space.allCases, id: \.rawValue) { space in option(space) }
                    }
                    Button { verify(enter: true) } label: {
                        HStack {
                            if test != nil { ProgressView().tint(.white) }
                            Text(test == nil ? "连接并进入豚豚" : "正在检查服务器…")
                            if test == nil { Image(systemName: "arrow.right") }
                        }
                        .font(.headline).foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 54)
                        .background(Ice.blue, in: RoundedRectangle(cornerRadius: 18))
                    }
                    .disabled(test != nil)
                    Text("进入后点右侧小胶囊，或用三指轻点屏幕，即可切换服务器。")
                        .font(.footnote).multilineTextAlignment(.center).foregroundStyle(Ice.slate)
                }
                .padding(.horizontal, 22).padding(.top, 20).padding(.bottom, 28)
                .frame(maxWidth: 500).frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .tint(Ice.blue).foregroundStyle(Ice.ink)
        .interactiveDismissDisabled(session.webView == nil || test != nil)
        .onDisappear { test?.cancel() }
    }

    private var addressField: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("服务器地址").font(.headline)
                Spacer()
                Button("测试连接") { verify(enter: false) }
                    .foregroundStyle(Ice.blue).font(.subheadline.bold()).disabled(test != nil)
            }
            HStack(spacing: 10) {
                Image(systemName: "link").foregroundStyle(Ice.slate)
                TextField(CampusServer.production, text: $address)
                    .focused($editing).textInputAutocapitalization(.never)
                    .autocorrectionDisabled().keyboardType(.URL)
                    .textContentType(.URL).submitLabel(.go)
                    .onSubmit { verify(enter: true) }
                    .onChange(of: address) { _ in clearStatus() }
                    .disabled(test != nil)
                if !address.isEmpty && editing {
                    Button { address = "" } label: {
                        Image(systemName: "xmark.circle.fill").foregroundStyle(Ice.slate)
                    }.accessibilityLabel("清空地址")
                }
            }
            .padding(.horizontal, 14).frame(minHeight: 54)
            .background(.white.opacity(0.94), in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(editing ? Ice.blue : .clear, lineWidth: 1.5))
            Group {
                if let issue {
                    Label(issue, systemImage: "exclamationmark.circle").foregroundStyle(Color.red)
                } else if let result {
                    Label("服务可达 · " + result.description, systemImage: "checkmark.circle.fill")
                        .foregroundStyle(Ice.blue)
                } else {
                    Text("填写 HTTPS 地址，可带 /app")
                }
                if address.lowercased().hasPrefix("http://") {
                    Label("HTTP 为明文连接，请仅用于可信网络和演示数据。", systemImage: "lock.open")
                }
            }.font(.footnote).foregroundStyle(Ice.slate)
        }
    }

    private func option(_ space: Space) -> some View {
        let selected = mode == space
        return Button {
            editing = false
            if space != mode { mode = space; clearStatus() }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: space == .demo ? "sparkles" : "tray.full.fill")
                    .font(.title3).foregroundStyle(selected ? Ice.blue : Ice.slate)
                    .frame(width: 40, height: 40)
                    .background(Color("Ice").opacity(0.7), in: Circle())
                VStack(alignment: .leading, spacing: 4) {
                    Text(space.title).font(.headline)
                    Text(space.detail).font(.footnote).foregroundStyle(Ice.slate)
                }
                Spacer(minLength: 0)
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(.title3).foregroundStyle(selected ? Ice.blue : Ice.slate.opacity(0.45))
            }
            .padding(14)
            .background(.white.opacity(selected ? 0.98 : 0.58), in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).stroke(selected ? Ice.blue : .clear, lineWidth: 1.5))
        }
        .buttonStyle(.plain).disabled(test != nil)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func clearStatus() {
        result = nil
        issue = nil
    }

    private func verify(enter: Bool) {
        guard test == nil else { return }
        clearStatus()
        editing = false
        guard let server = CampusServer(address, space: mode) else {
            issue = "请填写 HTTPS 根地址或 /app，去掉其他路径与参数。"
            return
        }
        test = Task { @MainActor in
            defer { test = nil }
            do {
                let status = try await server.check()
                guard !Task.isCancelled else { return }
                result = status
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                if enter { session.enter(server, status: status) }
            } catch {
                guard !Task.isCancelled else { return }
                issue = "未连到所选空间。请检查地址、端口、网络和本地网络权限。"
            }
        }
    }
}
