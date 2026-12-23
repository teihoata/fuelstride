import FuelstrideDesign
import FuelstrideKit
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

/// The toasts at the bottom of a Shop screen: the latest notice above the offline or saved-data
/// status, so a notice never hides that the person is offline.
struct ShopToastStack: View {
    let notice: ShopNotice?
    let status: String?
    var failure: LoadError?
    var onRetry: () -> Void = {}
    let onDismiss: () -> Void

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.sm) {
            if let notice = Self.visibleNotice(notice, status: status, failure: failure) {
                ShopNoticeView(notice: notice, onDismiss: onDismiss)
            }
            if let failure {
                RefreshNotice(failure: failure, onRetry: onRetry)
            }
            if let status {
                Toast(status, kind: .warning)
            }
        }
    }

    /// The notice to show beside the status: none when the status already says the same thing.
    static func visibleNotice(
        _ notice: ShopNotice?,
        status: String?,
        failure: LoadError? = nil
    ) -> ShopNotice? {
        if status != nil || failure != nil, notice?.repeatsStatus == true {
            return nil
        }
        return notice
    }
}

/// Shop notices float as glass toasts over the bottom of a screen, so they never push content.
private struct ShopToastsModifier: ViewModifier {
    let notice: ShopNotice?
    let status: String?
    let failure: LoadError?
    let onRetry: () -> Void
    let onDismiss: () -> Void

    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) {
            if notice != nil || status != nil || failure != nil {
                ShopToastStack(
                    notice: notice,
                    status: status,
                    failure: failure,
                    onRetry: onRetry,
                    onDismiss: onDismiss
                )
                .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                .padding(.bottom, GeneratedTokens.Spacing.sm)
            }
        }
    }
}

extension View {
    func shopToasts(
        notice: ShopNotice?,
        status: String? = nil,
        failure: LoadError? = nil,
        onRetry: @escaping () -> Void = {},
        onDismiss: @escaping () -> Void
    ) -> some View {
        modifier(ShopToastsModifier(
            notice: notice,
            status: status,
            failure: failure,
            onRetry: onRetry,
            onDismiss: onDismiss
        ))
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
