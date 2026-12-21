import FuelstrideDesign
import SwiftUI

/// One grocery item with tick-off, deep link to search at the retailer and
/// "already have it" to add it to the pantry.
struct ShopItemRow: View {
    let item: ShopItem
    let searchURL: URL?
    let retailerName: String
    let onToggle: () -> Void
    let onAlreadyHave: () -> Void

    @Environment(\.scheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
                tickButton
                VStack(alignment: .leading, spacing: 2) {
                    Text(
                        item.name,
                        role: .bodyLarge,
                        colorRole: item.checked ? .onSurfaceVariant : .onSurface
                    )
                    Text(details, role: .bodySmall, colorRole: .onSurfaceVariant)
                }
                Spacer(minLength: 0)
            }
            ViewThatFits(in: .horizontal) {
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    actions
                }
                VStack(alignment: .leading, spacing: 0) {
                    actions
                }
            }
        }
        .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
        .padding(.vertical, GeneratedTokens.Spacing.sm)
        .frame(minHeight: 44)
        .foregroundStyle(scheme.color(.onSurface))
        .fuelstrideAnimation(.spatialFast, value: item.checked)
    }

    private var tickButton: some View {
        SwiftUI.Button(action: onToggle) {
            ZStack {
                Circle()
                    .stroke(
                        scheme.color(item.checked ? .primary : .outline),
                        lineWidth: 2
                    )
                    .frame(width: 24, height: 24)
                if item.checked {
                    Circle()
                        .fill(scheme.color(.primary))
                        .frame(width: 24, height: 24)
                    Icon(.check, size: 14, colorRole: .onPrimary)
                }
            }
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel(
            item.checked
                ? "Mark \(item.name) as not bought"
                : "Mark \(item.name) as bought"
        )
        .accessibilityValue(item.checked ? "Ticked" : "Not ticked")
    }

    @ViewBuilder
    private var actions: some View {
        if let searchURL {
            Link(destination: searchURL) {
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    Icon(.search, size: 16)
                    Text("Search at \(retailerName)", role: .labelLarge)
                }
                .foregroundStyle(scheme.color(.primary))
                .padding(.horizontal, GeneratedTokens.Spacing.sm)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .accessibilityLabel("Search for \(item.name) at \(retailerName)")
            .accessibilityHint("Opens the retailer's website in your browser")
        }
        Button(variant: .text, action: onAlreadyHave) {
            Text("Already have it", role: .labelLarge)
        }
        .accessibilityLabel("Already have \(item.name), add to pantry")
    }

    private var details: String {
        var parts = [ShopFormat.quantity(item.quantity, unit: item.unit)]
        if let estimate = ShopFormat.itemEstimate(item.estimate) {
            parts.append(estimate)
        }
        return parts.joined(separator: " · ")
    }
}

/// A Shop notice shown as a dismissible toast above the content.
struct ShopNoticeView: View {
    let notice: ShopNotice
    let onDismiss: () -> Void

    var body: some View {
        Toast(message, kind: notice.kind.noticeKind, onDismiss: onDismiss)
    }

    private var message: String {
        guard let detail = notice.message, !detail.isEmpty else {
            return notice.title
        }
        return "\(notice.title). \(detail)"
    }
}

extension ShopNoticeKind {
    var noticeKind: NoticeKind {
        switch self {
        case .info: .info
        case .success: .success
        case .warning: .warning
        case .error: .error
        }
    }
}
