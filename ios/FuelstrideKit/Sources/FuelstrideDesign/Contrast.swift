import Foundation

/// The linear sRGB channels of a packed ARGB colour, each in the range 0...1.
public struct ColorChannels: Sendable, Equatable {
    public let red: Double
    public let green: Double
    public let blue: Double
}

/// WCAG contrast helpers used to check the generated schemes.
public enum Contrast {
    /// Splits a packed ARGB colour into its sRGB components in the range 0...1.
    public static func components(of argb: UInt32) -> ColorChannels {
        let red = Double((argb >> 16) & 0xFF) / 255.0
        let green = Double((argb >> 8) & 0xFF) / 255.0
        let blue = Double(argb & 0xFF) / 255.0
        return ColorChannels(red: red, green: green, blue: blue)
    }

    /// The WCAG relative luminance of an sRGB colour.
    public static func relativeLuminance(of argb: UInt32) -> Double {
        let components = components(of: argb)
        func linear(_ channel: Double) -> Double {
            channel <= 0.03928 ? channel / 12.92 : pow((channel + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * linear(components.red)
            + 0.7152 * linear(components.green)
            + 0.0722 * linear(components.blue)
    }

    /// The WCAG contrast ratio between two opaque colours.
    public static func ratio(_ first: UInt32, _ second: UInt32) -> Double {
        let luminanceA = relativeLuminance(of: first)
        let luminanceB = relativeLuminance(of: second)
        let lighter = max(luminanceA, luminanceB)
        let darker = min(luminanceA, luminanceB)
        return (lighter + 0.05) / (darker + 0.05)
    }

    /// Composites a foreground colour at an opacity over an opaque background, in sRGB.
    ///
    /// Used for the field scrim and muted paper ink, so contrast tests check the colour that
    /// actually reaches the screen.
    public static func composite(foreground: UInt32, over background: UInt32, alpha: Double) -> UInt32 {
        let blend = min(max(alpha, 0), 1)
        let front = components(of: foreground)
        let back = components(of: background)
        func channel(_ value: Double, _ base: Double) -> UInt32 {
            UInt32(((base + (value - base) * blend) * 255).rounded())
        }
        let red = channel(front.red, back.red)
        let green = channel(front.green, back.green)
        let blue = channel(front.blue, back.blue)
        return 0xFF00_0000 | (red << 16) | (green << 8) | blue
    }
}
