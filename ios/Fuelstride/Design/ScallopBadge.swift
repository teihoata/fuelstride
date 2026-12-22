import FuelstrideDesign
import SwiftUI

/// The scallop shape holding a short value or glyph; fills on completion.
struct ScallopBadge: View {
    private let text: String?
    private let symbol: FuelstrideSymbol?
    private let isFilled: Bool
    private let energy: Energy
    private let size: CGFloat
    private let labelText: String
    private let tileColors: (content: Color, fill: Color)?

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen

    init(
        text: String? = nil,
        symbol: FuelstrideSymbol? = nil,
        isFilled: Bool = false,
        energy: Energy? = nil,
        size: CGFloat = 56,
        tileColors: (content: Color, fill: Color)? = nil,
        accessibilityLabel: String
    ) {
        self.text = text
        self.symbol = symbol
        self.isFilled = isFilled
        self.energy = energy ?? .stride
        self.size = size
        self.labelText = accessibilityLabel
        self.tileColors = tileColors
    }

    var body: some View {
        ZStack {
            ScallopShape()
                .fill(fillColor)
            ScallopShape()
                .stroke(borderColor, lineWidth: isFilled ? 0 : 2)
            badgeContent
                .foregroundStyle(contentColor)
        }
        .frame(width: size, height: size)
        .animation(animation, value: isFilled)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(labelText)
        .accessibilityValue(AccessibilityText.badgeState(filled: isFilled))
        .fuelstrideSensoryFeedback(.success, trigger: isFilled) { oldValue, newValue in
            !oldValue && newValue
        }
    }

    @ViewBuilder
    private var badgeContent: some View {
        if let text {
            Text(text, role: .titleMedium, colorRole: nil, monospacedDigits: true)
                .foregroundStyle(contentColor)
        } else if let symbol {
            Icon(symbol, size: size * 0.42)
                .foregroundStyle(contentColor)
        }
    }

    private var energyValue: Energy { energy }

    private var fillColor: Color {
        if let tileColors {
            return isFilled ? tileColors.fill : Color.clear
        }
        return isFilled ? scheme.containerColor(energyValue) : scheme.color(.surfaceContainerHighest)
    }

    private var borderColor: Color {
        tileColors?.fill ?? scheme.accentColor(energyValue)
    }

    private var contentColor: Color {
        if let tileColors {
            return isFilled ? tileColors.content : tileColors.fill
        }
        return isFilled ? scheme.onContainerColor(energyValue) : scheme.accentColor(energyValue)
    }

    private var animation: Animation? {
        if isFrozen {
            return nil
        }
        return reduceMotion ? DesignMotion.crossfade : DesignMotion.spring(.spatialBouncy)
    }
}
