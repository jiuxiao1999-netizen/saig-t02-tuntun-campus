import SwiftUI
import WebKit
import AVFoundation

@main
struct TuntunCampusApp: App {
    var body: some Scene {
        WindowGroup {
            CampusView().preferredColorScheme(.light)
        }
    }
}

private struct CampusView: View {
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var session = BrowserSession()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Ice.sky.ignoresSafeArea()
            if let webView = session.webView {
                CampusPage(view: webView).id(ObjectIdentifier(webView)).ignoresSafeArea()
            }
            if session.loading || session.webView == nil {
                ZStack {
                    Ice.sky.ignoresSafeArea()
                    Image("Hero").resizable().scaledToFit().frame(width: 220)
                    VStack(spacing: 10) {
                        ProgressView().tint(Ice.blue)
                        Text("豚豚正在连接…").font(.subheadline.weight(.medium)).foregroundStyle(Ice.slate)
                        Button("服务器设置") { session.openSettings() }.font(.subheadline)
                    }.offset(y: 168)
                }
                .transition(.opacity)
            } else {
                Controls(session: session, voice: session.voice)
            }
        }
        .animation(reduceMotion ? nil : .easeOut(duration: 0.24), value: session.loading)
        .sheet(isPresented: $session.settings) {
            ConnectionSheet(session: session)
        }
        .sheet(item: $session.poster) { poster in
            ShareSheet(item: poster) { session.poster = nil }
                .onDisappear { poster.complete(false) }
        }
        .task {
            session.launch()
            await session.monitor()
        }
        .onChange(of: scenePhase) { phase in
            switch phase {
            case .active: session.setForeground(true)
            case .background: session.setForeground(false)
            default: break
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { _ in
            session.stopVoice()
        }
    }
}

private struct CampusPage: UIViewRepresentable {
    let view: WKWebView
    func makeUIView(context: Context) -> WKWebView { view }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

private struct ShareSheet: UIViewControllerRepresentable {
    let item: PosterShare
    let dismiss: () -> Void

    func makeUIViewController(context: Context) -> UIActivityViewController {
        let share = UIActivityViewController(activityItems: [item.image], applicationActivities: nil)
        share.completionWithItemsHandler = { _, completed, _, error in
            item.complete(completed, error: error)
            dismiss()
        }
        return share
    }

    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}

private struct Controls: View {
    @ObservedObject var session: BrowserSession
    @ObservedObject var voice: SpeechInput
    @State private var expanded = false

    var body: some View {
        ZStack(alignment: .top) {
            VStack {
                if session.problem != nil {
                    HStack(spacing: 12) {
                        Label("连接中断", systemImage: "wifi.slash")
                        Button("重连") { session.checkConnection() }
                        Button("切换服务器") { session.openSettings() }
                    }
                    .font(.subheadline.bold()).padding(.horizontal, 16).frame(minHeight: 46)
                    .background(.regularMaterial, in: Capsule())
                } else if let notice = session.notice {
                    Text(notice).font(.subheadline.weight(.medium))
                        .padding(.horizontal, 16).padding(.vertical, 10)
                        .background(.regularMaterial, in: Capsule()).allowsHitTesting(false)
                }
                Spacer()
            }
            .padding(.top, 4).padding(.horizontal, 10)
            .frame(maxWidth: .infinity)
            HStack(spacing: 0) {
                Spacer()
                if voice.phase != .idle {
                    Button {
                        session.toggleVoice()
                    } label: {
                        Label(voiceLabel, systemImage: "waveform.circle.fill")
                            .font(.subheadline.bold()).foregroundStyle(.white)
                            .padding(.horizontal, 16).frame(minHeight: 48)
                            .background(Ice.blue, in: Capsule())
                    }.padding(.trailing, 8)
                } else if expanded {
                    VStack(spacing: 0) {
                        Button {
                            expanded = false
                            session.toggleVoice()
                        } label: { row("语音说需求", "mic.fill") }
                        Button {
                            expanded = false
                            session.openSettings()
                        } label: { row("服务器设置", "server.rack") }
                        Divider().frame(width: 128)
                        Button { expanded = false } label: { row("收起", "chevron.right") }
                    }
                    .padding(6).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 22))
                    .shadow(color: Ice.ink.opacity(0.12), radius: 12, y: 6).padding(.trailing, 8)
                } else {
                    Button { expanded = true } label: {
                        Image(systemName: "waveform")
                            .font(.system(size: 14, weight: .semibold))
                            .frame(width: 26, height: 42)
                            .background(.thinMaterial, in: Capsule())
                            .overlay(Capsule().stroke(.white.opacity(0.65)))
                            .opacity(0.72).padding(.trailing, 3)
                            .frame(width: 44, height: 52, alignment: .trailing).contentShape(Rectangle())
                    }
                    .accessibilityLabel("语音输入和服务器设置")
                }
            }
            .frame(maxHeight: .infinity)
        }
        .tint(Ice.blue).foregroundStyle(Ice.ink)
    }

    private var voiceLabel: String {
        switch voice.phase {
        case .preparing: return "准备中 · 取消"
        case .listening: return "正在听 · 完成"
        case .finishing: return "识别中 · 停止"
        case .idle: return "语音输入"
        }
    }

    private func row(_ title: String, _ symbol: String) -> some View {
        Label(title, systemImage: symbol).font(.subheadline.weight(.semibold))
            .frame(minWidth: 128, minHeight: 44, alignment: .leading).padding(.horizontal, 8)
    }
}
