import Foundation
import FuelstrideKit
#if canImport(FoundationModels)
import FoundationModels
#endif

/// Apple's Foundation Models framework behind the Kit's runtime protocol. Everything is guarded
/// by availability checks so the app still runs on iOS 17 through 25.
struct FoundationModelsCoachRuntime: OnDeviceCoachRuntime {
    var availability: OnDeviceCoachAvailability {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available:
                return .available
            case .unavailable(let reason):
                switch reason {
                case .deviceNotEligible:
                    return .deviceNotEligible
                case .modelNotReady:
                    return .modelNotReady
                case .appleIntelligenceNotEnabled:
                    return .appleIntelligenceOff
                @unknown default:
                    return .unknown
                }
            }
        }
        #endif
        return .deviceNotEligible
    }

    var contextSize: Int {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            return max(0, SystemLanguageModel.default.contextSize)
        }
        #endif
        return 0
    }

    func tokenCount(for text: String) async -> Int {
        #if canImport(FoundationModels)
        if #available(iOS 26.4, *) {
            do {
                return try await SystemLanguageModel.default.tokenCount(for: Prompt { text })
            } catch {
                return Self.estimatedTokenCount(text)
            }
        }
        #endif
        return Self.estimatedTokenCount(text)
    }

    func makeSession(instructions: String) -> any OnDeviceCoachSession {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            return FoundationModelCoachSession(instructions: instructions)
        }
        #endif
        return FailingCoachSession()
    }

    /// A conservative estimate for iOS 26.0–26.3, before `tokenCount(for:)` existed. The context
    /// size still comes from `contextSize` on those versions.
    static func estimatedTokenCount(_ text: String) -> Int {
        max(1, (text.unicodeScalars.count + 3) / 4)
    }
}

/// A session for devices where Foundation Models is not available; it should never be reached
/// because the engine choice checks availability first.
private final class FailingCoachSession: OnDeviceCoachSession, @unchecked Sendable {
    func streamResponse(to prompt: String) -> AsyncThrowingStream<String, Error> {
        AsyncThrowingStream { continuation in
            continuation.finish(throwing: OnDeviceCoachError.modelNotReady)
        }
    }
}

#if canImport(FoundationModels)
@available(iOS 26.0, *)
private final class FoundationModelSessionBox: @unchecked Sendable {
    private let session: LanguageModelSession

    init(instructions: String) {
        session = LanguageModelSession(
            model: SystemLanguageModel.default,
            tools: [],
            instructions: instructions
        )
    }

    func streamResponse(to prompt: String) -> LanguageModelSession.ResponseStream<String> {
        session.streamResponse(to: Prompt { prompt })
    }
}

@available(iOS 26.0, *)
final class FoundationModelCoachSession: OnDeviceCoachSession, @unchecked Sendable {
    private let box: FoundationModelSessionBox

    init(instructions: String) {
        box = FoundationModelSessionBox(instructions: instructions)
    }

    func streamResponse(to prompt: String) -> AsyncThrowingStream<String, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    var previous = ""
                    for try await snapshot in box.streamResponse(to: prompt) {
                        try Task.checkCancellation()
                        let content = snapshot.content
                        let delta: String
                        if content.hasPrefix(previous) {
                            delta = String(content.dropFirst(previous.count))
                        } else {
                            delta = content
                        }
                        previous = content
                        if !delta.isEmpty {
                            continuation.yield(delta)
                        }
                    }
                    continuation.finish()
                } catch {
                    if error is CancellationError {
                        continuation.finish()
                    } else {
                        continuation.finish(throwing: Self.mapError(error))
                    }
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    private static func mapError(_ error: Error) -> OnDeviceCoachError {
        #if compiler(>=6.4)
        if #available(iOS 27.0, *) {
            if let languageError = error as? LanguageModelError {
                return mapLanguageModelError(languageError)
            }
            if let systemError = error as? SystemLanguageModel.Error {
                switch systemError {
                case .assetsUnavailable:
                    return .modelNotReady
                @unknown default:
                    return .failed
                }
            }
        } else if let generationError = error as? LanguageModelSession.GenerationError {
            return mapGenerationError(generationError)
        }
        #else
        if let generationError = error as? LanguageModelSession.GenerationError {
            return mapGenerationError(generationError)
        }
        #endif
        return .failed
    }

    #if compiler(>=6.4)
    @available(iOS 27.0, *)
    private static func mapLanguageModelError(_ error: LanguageModelError) -> OnDeviceCoachError {
        switch error {
        case .contextSizeExceeded:
            return .contextExceeded
        case .rateLimited:
            return .rateLimited
        case .refusal, .guardrailViolation:
            return .refused
        case .timeout, .unsupportedCapability, .unsupportedTranscriptContent,
             .unsupportedGenerationGuide, .unsupportedLanguageOrLocale:
            return .failed
        @unknown default:
            return .failed
        }
    }
    #endif

    private static func mapGenerationError(
        _ error: LanguageModelSession.GenerationError
    ) -> OnDeviceCoachError {
        switch error {
        case .exceededContextWindowSize:
            return .contextExceeded
        case .rateLimited:
            return .rateLimited
        case .refusal, .guardrailViolation:
            return .refused
        case .assetsUnavailable:
            return .modelNotReady
        default:
            return .failed
        }
    }
}
#endif
