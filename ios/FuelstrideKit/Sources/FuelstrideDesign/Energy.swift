import Foundation

/// The three energies and the two-energy dawn field, from
/// `docs/DESIGN_LANGUAGE.md` §1.1 and §1.3.
public enum Energy: String, CaseIterable, Sendable {
    case stride
    case fuel
    case dusk
    case dawn

    /// A plain label for accessibility and gallery captions.
    public var label: String {
        switch self {
        case .stride: "Stride"
        case .fuel: "Fuel"
        case .dusk: "Dusk"
        case .dawn: "Dawn"
        }
    }

    /// The generated field token for this energy.
    public var field: GeneratedTokens.FieldToken {
        switch self {
        case .stride: GeneratedTokens.Fields.stride
        case .fuel: GeneratedTokens.Fields.fuel
        case .dusk: GeneratedTokens.Fields.dusk
        case .dawn: GeneratedTokens.Fields.dawn
        }
    }

    /// The field's four colours in order: deep, mid, vivid and highlight.
    public func fieldColors(isDark: Bool) -> [UInt32] {
        isDark ? field.dark : field.light
    }

    /// The role family this energy uses for filled controls and tiles.
    public var role: EnergyRoles {
        switch self {
        case .stride, .dawn:
            EnergyRoles(
                accent: .primary,
                onAccent: .onPrimary,
                container: .primaryContainer,
                onContainer: .onPrimaryContainer
            )
        case .fuel:
            EnergyRoles(
                accent: .tertiary,
                onAccent: .onTertiary,
                container: .tertiaryContainer,
                onContainer: .onTertiaryContainer
            )
        case .dusk:
            EnergyRoles(
                accent: .secondary,
                onAccent: .onSecondary,
                container: .secondaryContainer,
                onContainer: .onSecondaryContainer
            )
        }
    }

    /// The two field colours behind the person's chat bubble: Dusk runs from mid to vivid, while
    /// Stride, Fuel and Dawn run from deep to mid. Both stops pass 4.5:1 with `onField` text.
    public func bubbleColors(isDark: Bool) -> [UInt32] {
        let colors = fieldColors(isDark: isDark)
        return self == .dusk ? [colors[1], colors[2]] : [colors[0], colors[1]]
    }

    /// The energy a tab or screen shows when it does not follow the day.
    public var fixedEnergy: Energy {
        self == .dawn ? .stride : self
    }
}

/// The colour roles belonging to one energy family.
public struct EnergyRoles: Sendable, Equatable {
    /// The family's main accent role.
    public let accent: ColorRole
    /// Text and glyphs on the accent role.
    public let onAccent: ColorRole
    /// The filled tile and badge container role.
    public let container: ColorRole
    /// Text and glyphs on the container role.
    public let onContainer: ColorRole
}

/// The paper surface used for receipts and paper-toned cards in either scheme.
public struct PaperTone: Sendable, Equatable {
    /// The paper background.
    public let surface: UInt32
    /// The ink on the paper.
    public let onSurface: UInt32
    /// Muted ink for secondary receipt text, still at least 4.5:1 on the paper.
    public let variant: UInt32
    /// The dotted leader and fine rules on the paper.
    public let rule: UInt32
}

extension Scheme {
    /// The role value of an energy family in this scheme.
    public func argb(for energy: Energy) -> [UInt32] {
        energy.fieldColors(isDark: isDark)
    }

    /// The paper tone for receipts: warm paper in both schemes, light ink on dark surfaces.
    public var paper: PaperTone {
        if isDark {
            guard let light = GeneratedTokens.lightSchemes[.brand] else {
                return PaperTone(
                    surface: self[.inverseSurface],
                    onSurface: self[.inverseOnSurface],
                    variant: self[.onSurfaceVariant],
                    rule: self[.outlineVariant]
                )
            }
            return PaperTone(
                surface: light.surfaceContainerLowest,
                onSurface: light.onSurface,
                variant: light.onSurfaceVariant,
                rule: light.outlineVariant
            )
        }
        return PaperTone(
            surface: self[.surfaceContainerLowest],
            onSurface: self[.onSurface],
            variant: self[.onSurfaceVariant],
            rule: self[.outlineVariant]
        )
    }
}
