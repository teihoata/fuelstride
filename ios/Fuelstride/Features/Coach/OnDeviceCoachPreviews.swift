import Foundation
import FuelstrideKit
import SwiftUI

/// A fake runtime for rendered previews and state tests. It never calls Apple's model.
private struct OnDevicePreviewRuntime: OnDeviceCoachRuntime {
    var availability: OnDeviceCoachAvailability = .available
    var contextSize: Int = 4000

    func tokenCount(for text: String) async -> Int {
        max(1, text.split { $0.isWhitespace || $0.isNewline }.count)
    }

    func makeSession(instructions: String) -> any OnDeviceCoachSession {
        OnDevicePreviewSession()
    }
}

private final class OnDevicePreviewSession: OnDeviceCoachSession, @unchecked Sendable {
    func streamResponse(to prompt: String) -> AsyncThrowingStream<String, Error> {
        AsyncThrowingStream { continuation in
            continuation.yield("Preview reply.")
            continuation.finish()
        }
    }
}

private struct OnDevicePreviewDataProvider: CoachLocalDataProvider {
    func loadLocalData(now: Date) async -> CoachLocalData {
        CoachLocalData(consent: nil, now: now)
    }
}

/// Builds the preview models for the on-device and unavailable Coach states.
@MainActor
enum OnDeviceCoachPreviewFactory {
    static func make(_ state: CoachPreviewState) -> OnDeviceCoachConversationModel {
        let model = OnDeviceCoachConversationModel(
            runtime: OnDevicePreviewRuntime(),
            dataProvider: OnDevicePreviewDataProvider(),
            store: InMemoryOnDeviceCoachConversationStore(),
            initialMessages: messages(for: state)
        )
        return model
    }

    private static func messages(for state: CoachPreviewState) -> [OnDeviceCoachMessage] {
        switch state {
        case .onDeviceConversation:
            return conversation
        case .onDeviceStreaming:
            return [
                OnDeviceCoachMessage(id: "u1", role: .user, text: "How is my readiness today?"),
                OnDeviceCoachMessage(
                    id: "a1",
                    role: .assistant,
                    text: "Your readiness is 78 and your load",
                    isStreaming: true
                )
            ]
        case .onDeviceFailed:
            return [
                OnDeviceCoachMessage(id: "u1", role: .user, text: "What should I eat today?"),
                OnDeviceCoachMessage(
                    id: "a1",
                    role: .assistant,
                    text: "Your target is 12,300",
                    errorMessage: OnDeviceCoachCopy.failureMessage(.failed),
                    canRetry: true
                )
            ]
        case .onDeviceRestarted:
            return conversation + [
                OnDeviceCoachMessage(
                    id: "notice-1",
                    role: .assistant,
                    text: OnDeviceCoachCopy.restartNotice,
                    isNotice: true
                ),
                OnDeviceCoachMessage(id: "u2", role: .user, text: "What is on my shopping list?"),
                OnDeviceCoachMessage(
                    id: "a2",
                    role: .assistant,
                    text: "You have three items left: rolled oats, milk and bananas."
                )
            ]
        case .onDeviceCannotDo:
            return [
                OnDeviceCoachMessage(id: "u1", role: .user, text: "Rewrite my training plan"),
                OnDeviceCoachMessage(
                    id: "a1",
                    role: .assistant,
                    text: "Changing your training plan needs a connected AI.",
                    offersConnectAI: true
                )
            ]
        default:
            return []
        }
    }

    private static var conversation: [OnDeviceCoachMessage] {
        [
            OnDeviceCoachMessage(id: "u1", role: .user, text: "How was my week?"),
            OnDeviceCoachMessage(
                id: "a1",
                role: .assistant,
                text: "You trained four times and your readiness is 78. Sleep and HRV both helped."
            )
        ]
    }
}

#Preview("Coach · On this iPhone · Empty · Dark") {
    CoachPreviewScreen(state: .onDeviceEmpty, mode: .dark)
}
#Preview("Coach · On this iPhone · Conversation · Light") {
    CoachPreviewScreen(state: .onDeviceConversation, mode: .light)
}
#Preview("Coach · Apple Intelligence off · Dark") {
    CoachPreviewScreen(state: .appleIntelligenceOff, mode: .dark)
}
