import AVFoundation
import Speech
import SwiftUI

@MainActor
final class SpeechInput: ObservableObject {
    enum Phase { case idle, preparing, listening, finishing }
    @Published private(set) var phase: Phase = .idle
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-CN"))
    private let engine = AVAudioEngine()
    private var task: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var timer: Task<Void, Never>?
    private var hasTap = false
    private var sessionActive = false
    private var recordingID: UUID?
    private var receivedText = false
    private var completion: ((String?) -> Void)?

    func begin(text: @escaping (String) -> Void, stopped: @escaping (String?) -> Void) {
        guard phase == .idle else { return }
        let id = UUID()
        recordingID = id
        completion = stopped
        receivedText = false
        phase = .preparing
        Task {
            let speechAllowed = await withCheckedContinuation { continuation in
                SFSpeechRecognizer.requestAuthorization { status in
                    continuation.resume(returning: status == .authorized)
                }
            }
            guard recordingID == id else { return }
            guard speechAllowed else {
                cancel("请在系统设置中允许豚豚使用语音识别，也可以继续打字。")
                return
            }
            let microphoneAllowed = await Self.microphonePermission()
            guard recordingID == id else { return }
            guard microphoneAllowed else {
                cancel("请在系统设置中允许豚豚使用麦克风，也可以继续打字。")
                return
            }
            guard UIApplication.shared.applicationState != .background,
                  let recognizer, recognizer.isAvailable else {
                cancel("中文识别暂不可用，请检查网络或继续打字。")
                return
            }
            do {
                try start(recognizer, id: id, text: text)
            } catch {
                cancel("麦克风暂时无法使用，请检查音频设备后重试。")
            }
        }
    }

    private static func microphonePermission() async -> Bool {
        if #available(iOS 17, *) {
            return await AVAudioApplication.requestRecordPermission()
        }
        return await withCheckedContinuation { continuation in
            AVAudioSession.sharedInstance().requestRecordPermission { continuation.resume(returning: $0) }
        }
    }

    private func start(_ recognizer: SFSpeechRecognizer, id: UUID,
                       text: @escaping (String) -> Void) throws {
        let audio = AVAudioSession.sharedInstance()
        try audio.setCategory(.record, mode: .measurement)
        try audio.setActive(true)
        sessionActive = true
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else {
            throw CocoaError(.featureUnsupported)
        }
        let buffer = SFSpeechAudioBufferRecognitionRequest()
        buffer.shouldReportPartialResults = true
        buffer.taskHint = .dictation
        request = buffer
        Self.attach(input, format: format, buffer: buffer)
        hasTap = true
        engine.prepare()
        try engine.start()
        phase = .listening
        task = recognizer.recognitionTask(with: buffer) { [weak self] result, error in
            let value = result?.bestTranscription.formattedString
            let final = result?.isFinal == true
            DispatchQueue.main.async {
                guard let self, self.recordingID == id else { return }
                if let value, !value.isEmpty {
                    self.receivedText = true
                    text(value)
                }
                if final || error != nil {
                    self.cancel(self.receivedText ? nil : "没听清，请再试一次或继续打字。")
                }
            }
        }
        timer = Task { [weak self] in
            try? await Task.sleep(for: .seconds(50))
            guard !Task.isCancelled, self?.recordingID == id else { return }
            self?.finish()
        }
    }

    // Audio taps run on the audio engine's thread, never the main actor.
    nonisolated private static func attach(_ input: AVAudioInputNode, format: AVAudioFormat,
                                           buffer: SFSpeechAudioBufferRecognitionRequest) {
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { samples, _ in
            buffer.append(samples)
        }
    }

    private func releaseMicrophone() {
        if engine.isRunning { engine.stop() }
        if hasTap {
            engine.inputNode.removeTap(onBus: 0)
            hasTap = false
        }
        request?.endAudio()
        request = nil
        if sessionActive {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            sessionActive = false
        }
    }

    func finish() {
        guard phase == .listening else { cancel(); return }
        phase = .finishing
        releaseMicrophone()
        timer?.cancel()
        timer = Task { [weak self] in
            try? await Task.sleep(for: .seconds(3))
            guard !Task.isCancelled, let self else { return }
            self.cancel(self.receivedText ? nil : "没听清，可以再试一次。")
        }
    }

    func cancel(_ notice: String? = nil) {
        recordingID = nil
        timer?.cancel()
        timer = nil
        releaseMicrophone()
        task?.cancel()
        task = nil
        phase = .idle
        let handler = completion
        completion = nil
        handler?(notice)
    }
}
