import FuelstrideDesign
import SwiftUI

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

/// Shop notices float as glass toasts over the bottom of a screen, so they never push content.
private struct ShopToastsModifier: ViewModifier {
    let notice: ShopNotice?
    let status: String?
    let onDismiss: () -> Void

    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) {
            if notice != nil || status != nil {
                Group {
                    if let notice {
                        ShopNoticeView(notice: notice, onDismiss: onDismiss)
                    } else if let status {
                        Toast(status, kind: .warning)
                    }
                }
                .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                .padding(.bottom, GeneratedTokens.Spacing.sm)
            }
        }
    }
}

extension View {
    func shopToasts(notice: ShopNotice?, status: String? = nil, onDismiss: @escaping () -> Void) -> some View {
        modifier(ShopToastsModifier(notice: notice, status: status, onDismiss: onDismiss))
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
