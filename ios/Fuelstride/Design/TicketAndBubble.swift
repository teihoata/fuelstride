import FuelstrideDesign
import SwiftUI

/// A proposal from the coach or a generator: a card with a perforated tear line, a summary above
/// it and the actions below. Accept is the only filled button.
struct Ticket<Summary: View>: View {
    private let eyebrow: String
    private let title: String
    private let accent: Energy
    private let acceptTitle: String
    private let secondaryTitle: String?
    private let footnote: String?
    private let onAccept: (() -> Void)?
    private let onSecondary: (() -> Void)?
    private let status: String?
    private let note: String?
    private let errorMessage: String?
    private let isBusy: Bool
    private let outlinesSecondary: Bool
    private let summary: Summary

    @Environment(\.scheme) private var scheme

    init(
        eyebrow: String,
        title: String,
        accent: Energy = .dusk,
        acceptTitle: String = "Accept",
        secondaryTitle: String? = "Not now",
        footnote: String? = nil,
        onAccept: (() -> Void)? = nil,
        onSecondary: (() -> Void)? = nil,
        status: String? = nil,
        note: String? = nil,
        errorMessage: String? = nil,
        isBusy: Bool = false,
        outlinesSecondary: Bool = false,
        @ViewBuilder summary: () -> Summary
    ) {
        self.outlinesSecondary = outlinesSecondary
        self.status = status
        self.note = note
        self.errorMessage = errorMessage
        self.isBusy = isBusy
        self.eyebrow = eyebrow
        self.title = title
        self.accent = accent
        self.acceptTitle = acceptTitle
        self.secondaryTitle = secondaryTitle
        self.footnote = footnote
        self.onAccept = onAccept
        self.onSecondary = onSecondary
        self.summary = summary()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text(eyebrow, role: .eyebrow, colorRole: nil)
                    .foregroundStyle(scheme.accentColor(accent))
                Text(title, role: .titleLarge, colorRole: .onSurface)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                summary
                    .foregroundStyle(scheme.color(.onSurfaceVariant))
            }
            .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
            .padding(.top, GeneratedTokens.Spacing.lg)
            .padding(.bottom, GeneratedTokens.Spacing.md)
            TicketTearLine()
            footer
                .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
                .padding(.vertical, GeneratedTokens.Spacing.md)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(scheme.color(.surfaceContainerHigh), in: ShapeScale.lg.roundedRectangle)
        .accessibilityElement(children: .contain)
    }

    /// The stub under the tear line: the outcome once answered, otherwise the two actions.
    private var footer: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            if let footnote {
                Text(footnote, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let errorMessage {
                Text(errorMessage, role: .labelMedium, colorRole: .error)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let status {
                Text(status, role: .eyebrow, colorRole: .onSurface)
                    .frame(minHeight: 44)
            } else {
                actions
                    .disabled(isBusy)
                    .opacity(isBusy ? 0.5 : 1)
            }
            if let note {
                Text(note, role: .labelMedium, colorRole: .onSurfaceVariant)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var actions: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                actionButtons
                Spacer(minLength: 0)
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                actionButtons
            }
        }
    }

    @ViewBuilder
    private var actionButtons: some View {
        if let onAccept {
            SwiftUI.Button(action: onAccept) {
                Text(acceptTitle, role: .labelLarge, colorRole: nil)
                    .foregroundStyle(scheme.onContainerColor(accent))
                    .padding(.horizontal, 22)
                    .frame(minHeight: 44)
                    .background(scheme.containerColor(accent), in: ShapeScale.full.roundedRectangle)
            }
            .buttonStyle(PressedButtonStyle())
            .accessibilityLabel(acceptTitle)
        }
        if let secondaryTitle, let onSecondary {
            SwiftUI.Button(action: onSecondary) {
                Text(secondaryTitle, role: .labelLarge, colorRole: nil)
                    .foregroundStyle(scheme.color(.onSurface))
                    .padding(.horizontal, 18)
                    .frame(minHeight: 44)
                    .background(scheme.color(.surfaceContainerHighest), in: ShapeScale.full.roundedRectangle)
                    .overlay {
                        if outlinesSecondary {
                            ShapeScale.full.roundedRectangle
                                .strokeBorder(scheme.color(.outline), lineWidth: 1.5)
                        }
                    }
            }
            .buttonStyle(PressedButtonStyle())
            .accessibilityLabel(secondaryTitle)
        }
    }
}

extension Ticket where Summary == EmptyView {
    init(
        eyebrow: String,
        title: String,
        accent: Energy = .dusk,
        acceptTitle: String = "Accept",
        secondaryTitle: String? = "Not now",
        footnote: String? = nil,
        onAccept: (() -> Void)? = nil,
        onSecondary: (() -> Void)? = nil,
        status: String? = nil,
        note: String? = nil,
        errorMessage: String? = nil,
        isBusy: Bool = false
    ) {
        self.init(
            eyebrow: eyebrow,
            title: title,
            accent: accent,
            acceptTitle: acceptTitle,
            secondaryTitle: secondaryTitle,
            footnote: footnote,
            onAccept: onAccept,
            onSecondary: onSecondary,
            status: status,
            note: note,
            errorMessage: errorMessage,
            isBusy: isBusy
        ) {
            EmptyView()
        }
    }
}

/// The perforated tear line across a ticket, with notches at both card edges.
private struct TicketTearLine: View {
    @Environment(\.scheme) private var scheme

    var body: some View {
        DashedTear()
            .stroke(scheme.color(.outline), style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
            .frame(height: 2)
            .padding(.horizontal, 14)
            .overlay(alignment: .leading) {
                notch.offset(x: -10)
            }
            .overlay(alignment: .trailing) {
                notch.offset(x: 10)
            }
            .accessibilityHidden(true)
    }

    private var notch: some View {
        Circle()
            .fill(scheme.color(.surface))
            .frame(width: 20, height: 20)
    }
}

private struct DashedTear: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        return path
    }
}

/// Chat bubbles: the person's on their energy field colour with `onField` text, the coach's on
/// `surfaceContainerHigh`. A streaming reply shows a soft shimmer along its last line.
struct Bubble: View {
    private let text: String
    private let isPerson: Bool
    private let energy: Energy
    private let isStreaming: Bool

    @Environment(\.scheme) private var scheme

    init(_ text: String, isPerson: Bool = false, energy: Energy = .dusk, isStreaming: Bool = false) {
        self.text = text
        self.isPerson = isPerson
        self.energy = energy
        self.isStreaming = isStreaming
    }

    var body: some View {
        HStack {
            if isPerson {
                Spacer(minLength: 40)
            }
            bubbleContent
                .padding(.horizontal, 18)
                .padding(.vertical, 14)
                .background(background)
                .clipShape(bubbleShape)
            if !isPerson {
                Spacer(minLength: 40)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(AccessibilityText.bubble(isPerson: isPerson, text: text))
        .accessibilityAddTraits(.isStaticText)
    }

    @ViewBuilder
    private var bubbleContent: some View {
        if isStreaming && !isPerson {
            streamingLines
        } else {
            Text(text, role: .bodyLarge, colorRole: nil)
                .foregroundStyle(textColor)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var streamingLines: some View {
        let lines = text.components(separatedBy: "\n")
        return VStack(alignment: .leading, spacing: 2) {
            ForEach(lines.indices, id: \.self) { index in
                if index == lines.count - 1 {
                    shimmeringText(lines[index])
                } else {
                    Text(lines[index], role: .bodyLarge, colorRole: nil)
                        .foregroundStyle(textColor)
                }
            }
        }
    }

    private func shimmeringText(_ line: String) -> some View {
        Text(line, role: .bodyLarge, colorRole: nil)
            .foregroundStyle(textColor)
            .overlay {
                ShimmerSweep()
                    .mask {
                        Text(line, role: .bodyLarge, colorRole: .onSurface)
                            .foregroundStyle(.white)
                    }
            }
            .accessibilityHidden(true)
    }

    private var bubbleShape: UnevenRoundedRectangle {
        if isPerson {
            return UnevenRoundedRectangle(
                topLeadingRadius: 24,
                bottomLeadingRadius: 24,
                bottomTrailingRadius: 8,
                topTrailingRadius: 24,
                style: .continuous
            )
        }
        return UnevenRoundedRectangle(
            topLeadingRadius: 8,
            bottomLeadingRadius: 24,
            bottomTrailingRadius: 24,
            topTrailingRadius: 24,
            style: .continuous
        )
    }

    @ViewBuilder
    private var background: some View {
        if isPerson {
            let field = energy.bubbleColors(isDark: scheme.isDark)
            LinearGradient(
                colors: [Color(argb: field[0]), Color(argb: field[1])],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        } else {
            scheme.color(.surfaceContainerHigh)
        }
    }

    private var textColor: Color {
        if isPerson {
            return Color(argb: energy.field.onField)
        }
        return scheme.color(.onSurface)
    }
}

/// A soft horizontal shimmer swept over a streaming reply's last line.
private struct ShimmerSweep: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen
    @State private var phase: CGFloat = -1

    var body: some View {
        GeometryReader { geometry in
            let width = geometry.size.width
            LinearGradient(
                colors: [.clear, .white.opacity(0.75), .clear],
                startPoint: .leading,
                endPoint: .trailing
            )
            .frame(width: width * 0.55)
            .offset(x: phase * width * 1.4)
        }
        .onAppear {
            guard !reduceMotion, !isFrozen else { return }
            phase = -1
            withAnimation(.linear(duration: 1.4).repeatForever(autoreverses: false)) {
                phase = 1.2
            }
        }
        .accessibilityHidden(true)
    }
}
