import FuelstrideDesign
import SwiftUI

/// The person's initials in a glass circle; opens Settings from Today.
///
/// In a navigation bar on iOS 26 the system already puts a toolbar item on glass, so
/// `inSystemGlass` draws the initials alone: glass never sits on glass.
struct AvatarButton: View {
    private let initials: String?
    private let inSystemGlass: Bool
    private let action: () -> Void

    @Environment(\.scheme) private var scheme

    init(initials: String?, inSystemGlass: Bool = false, action: @escaping () -> Void) {
        self.initials = initials
        self.inSystemGlass = inSystemGlass
        self.action = action
    }

    var body: some View {
        SwiftUI.Button(action: action) {
            if inSystemGlass {
                label
            } else {
                GlassSurface(shape: .full) {
                    label
                }
            }
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel("Settings")
    }

    private var label: some View {
        Group {
            if let initials {
                SwiftUI.Text(verbatim: initials)
                    .font(.system(size: 15, weight: .heavy))
            } else {
                Icon(.account, size: 22)
            }
        }
        .foregroundStyle(scheme.color(.onSurface))
        .frame(width: 44, height: 44)
        .contentShape(Circle())
        // Fixed-size chrome, like a system bar button: it offers the large content viewer
        // instead of growing with Dynamic Type.
        .accessibilityShowsLargeContentViewer {
            Icon(.account)
            SwiftUI.Text("Settings")
        }
    }
}
