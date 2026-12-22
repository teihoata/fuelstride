import FuelstrideDesign
import SwiftUI

/// "Continue with Google", to Google's branding guidelines: their colours, their unaltered "G",
/// Google Sans Medium and their iOS spacing, all scaled together from the 44 pt pill.
/// https://developers.google.com/identity/branding-guidelines
///
/// The colours are Google's, not roles. Their dark button goes on paper and their light one on ink,
/// so it stands out on either.
struct GoogleSignInButton: View {
    let action: () -> Void

    static let title = "Continue with Google"
    static let fontName = "GoogleSans-Medium"
    private static let scale: CGFloat = 1.25
    /// A pill on one line; still the same corners when large text wraps to two.
    private static let shape = RoundedRectangle(cornerRadius: 22 * scale, style: .continuous)

    @Environment(\.scheme) private var scheme
    @Environment(\.isEnabled) private var isEnabled
    @ScaledMetric(relativeTo: .body) private var logoSize: CGFloat = 20 * scale

    var body: some View {
        SwiftUI.Button(action: action) {
            HStack(spacing: 12 * Self.scale) {
                Image(scheme.isDark ? "GoogleGOnWhite" : "GoogleGOnInk")
                    .resizable()
                    .frame(width: logoSize, height: logoSize)
                    .accessibilityHidden(true)
                SwiftUI.Text(Self.title)
                    .font(.custom(Self.fontName, size: 14 * Self.scale, relativeTo: .body))
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .foregroundStyle(Color(argb: scheme.isDark ? 0xFF1F_1F1F : 0xFFE3_E3E3))
            }
            .padding(.horizontal, 16)
            .padding(.vertical, GeneratedTokens.Spacing.sm)
            .frame(maxWidth: .infinity, minHeight: 44 * Self.scale)
            .background(Color(argb: scheme.isDark ? 0xFFFF_FFFF : 0xFF13_1314), in: Self.shape)
            .overlay {
                Self.shape.strokeBorder(Color(argb: scheme.isDark ? 0xFF74_7775 : 0xFF8E_918F), lineWidth: 1)
            }
            .contentShape(Self.shape)
            // Fades as one piece, or the G's own background would show through when disabled.
            .compositingGroup()
        }
        .buttonStyle(PressedButtonStyle())
        .opacity(isEnabled ? 1 : 0.5)
        // Past twice the size "Continue" no longer fits beside the G and would break in two.
        .dynamicTypeSize(...DynamicTypeSize.accessibility3)
    }
}
