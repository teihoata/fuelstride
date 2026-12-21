import FuelstrideDesign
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
                Text(title, role: .titleSmall)
                if let message {
                    Text(message, role: .bodyMedium)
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

/// An empty state with an icon, explanation and optional primary action.
struct EmptyState: View {
    private let title: String
    private let message: String
    private let systemImage: FuelstrideSymbol
    private let actionTitle: String?
    private let action: (() -> Void)?

    @Environment(\.scheme) private var scheme

    init(
        title: String,
        message: String,
        systemImage: FuelstrideSymbol = .info,
        actionTitle: String? = nil,
        action: (() -> Void)? = nil
    ) {
        self.title = title
        self.message = message
        self.systemImage = systemImage
        self.actionTitle = actionTitle
        self.action = action
    }

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.lg) {
            ZStack {
                Circle()
                    .fill(scheme.color(.secondaryContainer))
                    .frame(width: 64, height: 64)
                Icon(systemImage, size: 28, colorRole: .onSecondaryContainer)
            }
            Text(title, role: .titleLarge)
                .multilineTextAlignment(.center)
                .accessibilityAddTraits(.isHeader)
            Text(message, role: .bodyMedium, colorRole: .onSurfaceVariant)
                .multilineTextAlignment(.center)
            if let actionTitle, let action {
                Button(actionTitle, variant: .filled, action: action)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(GeneratedTokens.Spacing.xl)
    }
}

/// An error state with a retry action.
struct ErrorState: View {
    private let title: String
    private let message: String
    private let systemImage: FuelstrideSymbol
    private let retryTitle: String
    private let onRetry: (() -> Void)?

    @Environment(\.scheme) private var scheme

    init(
        title: String,
        message: String,
        systemImage: FuelstrideSymbol = .warning,
        retryTitle: String = "Try again",
        onRetry: (() -> Void)? = nil
    ) {
        self.title = title
        self.message = message
        self.systemImage = systemImage
        self.retryTitle = retryTitle
        self.onRetry = onRetry
    }

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.lg) {
            ZStack {
                Circle()
                    .fill(scheme.color(.errorContainer))
                    .frame(width: 64, height: 64)
                Icon(systemImage, size: 28, colorRole: .onErrorContainer)
            }
            Text(title, role: .titleLarge)
                .multilineTextAlignment(.center)
                .accessibilityLabel("Error: \(title)")
                .accessibilityAddTraits(.isHeader)
            Text(message, role: .bodyMedium, colorRole: .onSurfaceVariant)
                .multilineTextAlignment(.center)
            if let onRetry {
                Button(retryTitle, variant: .filled, action: onRetry)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(GeneratedTokens.Spacing.xl)
    }
}
