import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The semantic kinds a banner or toast can carry.
enum NoticeKind: String, CaseIterable, Sendable {
    case info
    case success
    case warning
    case error

    var symbol: FuelstrideSymbol {
        switch self {
        case .info: .info
        case .success: .success
        case .warning: .warning
        case .error: .error
        }
    }

    var label: String {
        switch self {
        case .info: "Information"
        case .success: "Success"
        case .warning: "Warning"
        case .error: "Error"
        }
    }

    var containerRole: ColorRole {
        switch self {
        case .info: .secondaryContainer
        case .success: .primaryContainer
        case .warning: .tertiaryContainer
        case .error: .errorContainer
        }
    }

    var foregroundRole: ColorRole {
        switch self {
        case .info: .onSecondaryContainer
        case .success: .onPrimaryContainer
        case .warning: .onTertiaryContainer
        case .error: .onErrorContainer
        }
    }
}

/// An inline message on an opaque tonal container, with an optional text action.
struct Banner: View {
    private let title: String
    private let message: String?
    private let kind: NoticeKind
    private let actionTitle: String?
    private let action: (() -> Void)?

    @Environment(\.scheme) private var scheme

    init(
        _ title: String,
        message: String? = nil,
        kind: NoticeKind = .info,
        actionTitle: String? = nil,
        action: (() -> Void)? = nil
    ) {
        self.title = title
        self.message = message
        self.kind = kind
        self.actionTitle = actionTitle
        self.action = action
    }

    var body: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
            Icon(kind.symbol, accessibilityLabel: kind.label, size: 20)
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                // Always as tall as its words: a tight stack would otherwise cut them short.
                Text(title, role: .titleSmall)
                    .fixedSize(horizontal: false, vertical: true)
                if let message {
                    Text(message, role: .bodyMedium)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let actionTitle, let action {
                    SwiftUI.Button(action: action) {
                        Text(actionTitle, role: .labelLarge)
                    }
                    .buttonStyle(PressedButtonStyle())
                    .frame(minHeight: 44)
                }
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(scheme.color(kind.foregroundRole))
        .padding(GeneratedTokens.Spacing.cardPadding)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(scheme.color(kind.containerRole), in: ShapeScale.md.roundedRectangle)
        .accessibilityElement(children: .contain)
    }
}

/// A short transient message on glass chrome, with an optional dismiss action.
struct Toast: View {
    private let message: String
    private let kind: NoticeKind
    private let onDismiss: (() -> Void)?

    @Environment(\.scheme) private var scheme

    init(_ message: String, kind: NoticeKind = .info, onDismiss: (() -> Void)? = nil) {
        self.message = message
        self.kind = kind
        self.onDismiss = onDismiss
    }

    var body: some View {
        GlassSurface(shape: .md) {
            HStack(spacing: GeneratedTokens.Spacing.md) {
                Icon(kind.symbol, accessibilityLabel: kind.label, size: 18)
                Text(message, role: .bodyMedium)
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                if let onDismiss {
                    IconButton(.close, accessibilityLabel: "Dismiss", action: onDismiss)
                }
            }
            .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
            .padding(.vertical, GeneratedTokens.Spacing.xs)
            .foregroundStyle(scheme.color(.onSurface))
        }
        .accessibilityElement(children: .contain)
    }
}

/// Saved data is on screen and could not be refreshed: says why, with a way to try again.
struct RefreshNotice: View {
    let failure: LoadError
    let onRetry: () -> Void

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        // At accessibility sizes the button goes under the words, which then keep the full width.
        let layout = dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: GeneratedTokens.Spacing.xs))
            : AnyLayout(HStackLayout(spacing: GeneratedTokens.Spacing.md))
        GlassSurface(shape: .md) {
            layout {
                HStack(spacing: GeneratedTokens.Spacing.md) {
                    Icon(NoticeKind.warning.symbol, accessibilityLabel: NoticeKind.warning.label, size: 18)
                    Text(RefreshCopy.message(for: failure), role: .bodyMedium)
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                SwiftUI.Button(action: onRetry) {
                    Text(RefreshCopy.retry, role: .labelLarge)
                        .fixedSize()
                        .frame(minHeight: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(PressedButtonStyle())
            }
            .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
            .padding(.vertical, GeneratedTokens.Spacing.xs)
            .foregroundStyle(scheme.color(.onSurface))
        }
        .accessibilityElement(children: .contain)
    }
}

/// The large shape in a screen's energy used by empty and error states.
enum EnergyMarkShape: String, CaseIterable, Sendable {
    case scallop
    case arc
    case chevron
}

/// One large shape in the screen's energy: a scallop, a 270-degree arc or the double chevron.
private struct EnergyMark: View {
    let shape: EnergyMarkShape
    let energy: Energy

    @Environment(\.scheme) private var scheme

    var body: some View {
        ZStack {
            switch shape {
            case .scallop:
                ScallopShape()
                    .fill(scheme.containerColor(energy))
                ScallopShape()
                    .stroke(scheme.accentColor(energy), lineWidth: 3)
                Circle()
                    .fill(scheme.onContainerColor(energy))
                    .frame(width: 26, height: 26)
            case .arc:
                Circle()
                    .trim(from: 0, to: 0.75)
                    .stroke(
                        scheme.accentColor(energy),
                        style: StrokeStyle(lineWidth: 12, lineCap: .round)
                    )
                    .rotationEffect(.degrees(135))
                    .padding(14)
            case .chevron:
                TabGlyph(glyph: GeneratedTokens.Glyphs.appMark, isFilled: true, size: 76)
                    .foregroundStyle(scheme.accentColor(energy))
            }
        }
        .frame(width: 104, height: 104)
        .accessibilityHidden(true)
    }
}

/// An empty state: a statement, one large shape in the screen's energy and one action.
struct EmptyState: View {
    private let title: String
    private let message: String
    private let actionTitle: String?
    private let action: (() -> Void)?
    private let shape: EnergyMarkShape

    @Environment(\.energy) private var energy

    init(
        title: String,
        message: String,
        systemImage: FuelstrideSymbol = .info,
        actionTitle: String? = nil,
        shape: EnergyMarkShape = .scallop,
        action: (() -> Void)? = nil
    ) {
        self.title = title
        self.message = message
        self.actionTitle = actionTitle
        self.action = action
        self.shape = shape
        _ = systemImage
    }

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.lg) {
            EnergyMark(shape: shape, energy: energy)
            Statement(title)
                .multilineTextAlignment(.center)
            Text(message, role: .bodyMedium, colorRole: .onSurfaceVariant)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
            if let actionTitle, let action {
                Button(actionTitle, variant: .filled, action: action)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, GeneratedTokens.Spacing.xl)
    }
}

/// An error state: a statement, one large shape in the screen's energy and a retry action.
struct ErrorState: View {
    private let title: String
    private let message: String
    private let retryTitle: String
    private let onRetry: (() -> Void)?
    private let shape: EnergyMarkShape

    @Environment(\.energy) private var energy

    init(
        title: String,
        message: String,
        systemImage: FuelstrideSymbol = .warning,
        retryTitle: String = "Try again",
        shape: EnergyMarkShape = .arc,
        onRetry: (() -> Void)? = nil
    ) {
        self.title = title
        self.message = message
        self.retryTitle = retryTitle
        self.onRetry = onRetry
        self.shape = shape
        _ = systemImage
    }

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.lg) {
            EnergyMark(shape: shape, energy: energy)
            Statement(title)
                .multilineTextAlignment(.center)
                .accessibilityLabel("Error: \(title)")
            Text(message, role: .bodyMedium, colorRole: .onSurfaceVariant)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
            if let onRetry {
                Button(retryTitle, variant: .filled, action: onRetry)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, GeneratedTokens.Spacing.xl)
    }
}
