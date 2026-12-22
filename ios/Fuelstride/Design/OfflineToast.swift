import FuelstrideDesign
import SwiftUI

extension View {
    /// A glass toast floating at the bottom while `message` is set, for offline and saved-data
    /// states. It adds to the scroll inset, so content is never pushed or hidden for good.
    func toast(_ message: String?, kind: NoticeKind = .warning, onDismiss: (() -> Void)? = nil) -> some View {
        safeAreaInset(edge: .bottom, spacing: 0) {
            if let message {
                Toast(message, kind: kind, onDismiss: onDismiss)
                    .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                    .padding(.bottom, GeneratedTokens.Spacing.sm)
            }
        }
    }
}
