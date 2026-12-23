import FuelstrideDesign
import FuelstrideKit
import SafariServices
import SwiftUI
import UIKit

struct AiKeyBrowserURL: Identifiable {
    let url: URL
    var id: String { url.absoluteString }
}

/// The top state card: the state line on a Dusk energy field, with what it means on paper/ink.
struct AiKeyHeroCard: View {
    let status: AiKeyStatus

    var body: some View {
        KeyHeroCard(eyebrow: "AI KEY", title: status.title, detail: status.detail, energy: .dusk)
    }
}

/// The state card shared by the key screens.
struct KeyHeroCard: View {
    let eyebrow: String
    let title: String
    let detail: String
    let energy: Energy

    @Environment(\.scheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text(eyebrow, role: .eyebrow, colorRole: nil)
                Statement(title)
            }
            .onFieldContent()
            .padding(GeneratedTokens.Spacing.cardPadding)
            .frame(maxWidth: .infinity, minHeight: 152, alignment: .bottomLeading)
            .background {
                EnergyField(energy, showsScrim: true)
            }
            Text(detail, role: .bodyMedium, colorRole: .onSurfaceVariant)
                .fixedSize(horizontal: false, vertical: true)
                .padding(GeneratedTokens.Spacing.cardPadding)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(scheme.color(.surfaceContainerLow))
        }
        .clipShape(heroCardShape)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(title). \(detail)")
        .accessibilityAddTraits(.isHeader)
    }
}

struct AiKeyStepBadge: View {
    let number: Int

    @Environment(\.scheme) private var scheme
    @Environment(\.energy) private var energy

    var body: some View {
        ZStack {
            ScallopShape()
                .fill(scheme.containerColor(energy))
            Text("\(number)", role: .titleMedium, colorRole: nil)
                .foregroundStyle(scheme.onContainerColor(energy))
        }
        .frame(width: 44, height: 44)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Step \(number)")
    }
}

struct AiKeyStepRow<Content: View>: View {
    let number: Int
    let content: Content

    init(number: Int, @ViewBuilder content: () -> Content) {
        self.number = number
        self.content = content()
    }

    var body: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
            AiKeyStepBadge(number: number)
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                content
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .contain)
    }
}

/// A problem stays beside the controls it is about; good news is a toast (see `aiKeyToast`).
struct AiKeyNoticeBanner: View {
    let notice: AiKeyNotice
    let onDismiss: () -> Void

    var body: some View {
        if notice.kind == .error || notice.kind == .warning {
            Banner(
                notice.title,
                message: notice.message,
                kind: notice.kind == .error ? .error : .warning,
                actionTitle: "Dismiss",
                action: onDismiss
            )
        }
    }
}

extension View {
    /// Shows a saved or removed key as a toast, so the screen doesn't move.
    func aiKeyToast(_ model: AiKeySettingsViewModel) -> some View {
        let notice = model.notice.flatMap { $0.kind == .success || $0.kind == .info ? $0 : nil }
        return toast(
            notice.map { [$0.title, $0.message].compactMap { $0 }.joined(separator: ". ") },
            kind: notice?.kind == .success ? .success : .info
        ) {
            model.dismissNotice()
        }
    }
}

/// The system PasteButton in the live app, with a static form for rendered images.
struct AiKeyPasteButton: View {
    let onPaste: ([String]) -> Void

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

    var body: some View {
        if isFrozen {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                Icon(.copy, size: 20, colorRole: .onSecondaryContainer)
                Text(AiKeyCopy.pasteButtonTitle, role: .labelLarge, colorRole: .onSecondaryContainer)
            }
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(scheme.color(.secondaryContainer), in: ShapeScale.full.roundedRectangle)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(AiKeyCopy.pasteButtonTitle)
        } else {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text(AiKeyCopy.pasteButtonTitle, role: .labelLarge)
                PasteButton(payloadType: String.self) { strings in
                    onPaste(strings)
                }
                .labelStyle(.titleAndIcon)
                .controlSize(.large)
                .buttonBorderShape(.capsule)
                .tint(scheme.color(.secondaryContainer))
                .frame(minHeight: 52)
                .accessibilityLabel(AiKeyCopy.pasteButtonTitle)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// The secure API key field. The key is never shown again after saving and never rendered in
/// screenshots or previews.
struct AiKeySecureField: View {
    @Binding var text: String
    let isDisabled: Bool
    var label = AiKeyCopy.keyFieldLabel
    var prompt = AiKeyCopy.keyFieldPrompt

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(label, role: .labelLarge, colorRole: .onSurfaceVariant)
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                Icon(.ai, size: 18, colorRole: .onSurfaceVariant)
                if isFrozen {
                    frozenText
                } else {
                    SecureField(
                        "",
                        text: $text,
                        prompt: SwiftUI.Text(prompt)
                    )
                    .textFieldStyle(.plain)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .font(fieldFont)
                    .foregroundStyle(scheme.color(.onSurface))
                    .tint(scheme.color(.primary))
                    .privacySensitive()
                    .accessibilityLabel(label)
                    .accessibilityValue(fieldAccessibilityValue)
                    .disabled(isDisabled)
                }
            }
            .padding(.horizontal, GeneratedTokens.Spacing.md)
            .padding(.vertical, GeneratedTokens.Spacing.sm)
            .frame(minHeight: 48)
            .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.xs.roundedRectangle)
        }
    }

    private var frozenText: some View {
        SwiftUI.Text(text.isEmpty ? prompt : String(repeating: "•", count: 12))
            .font(fieldFont)
            .foregroundStyle(scheme.color(text.isEmpty ? .onSurfaceVariant : .onSurface))
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(label)
            .accessibilityValue(fieldAccessibilityValue)
    }

    private var fieldAccessibilityValue: String {
        text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Empty" : "Entered"
    }

    private var fieldFont: Font {
        let style = TextRole.bodyLarge.style(at: dynamicTypeSize.typeSizeStep)
        return Font.system(size: style.size, weight: DesignFont.weight(style.weight))
    }
}

/// The error state of the AI screen with a retry.
struct SettingsAiKeyErrorState: View {
    let failure: AiKeyFailure
    let onRetry: () -> Void

    var body: some View {
        Screen {
            ErrorState(
                title: failure == .offline ? "You're offline" : "Couldn't load your AI settings",
                message: failure.message,
                systemImage: failure == .offline ? .warning : .error,
                retryTitle: "Try again"
            ) {
                onRetry()
            }
        }
        .energy(.dusk)
    }
}

/// Opens a web page in the system Safari view controller.
struct SafariView: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        SFSafariViewController(url: url)
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
