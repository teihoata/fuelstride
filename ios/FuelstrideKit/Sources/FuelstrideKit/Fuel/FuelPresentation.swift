import Foundation

/// The headline on the Fuel hero, from the selected day and the day after it.
public enum FuelDayStatement {
    /// First match wins: hard day, rest day, long session tomorrow, otherwise.
    public static func text(today: DayType?, tomorrow: DayType?, noPlan: Bool = false) -> String {
        if today == .hard {
            return "Hard day. Eat for it."
        }
        if today == .rest {
            return noPlan ? "No plan. Eat steady." : "Rest day. Eat steady."
        }
        if tomorrow == .long {
            return "Long one tomorrow. Carbs tonight."
        }
        return "Fuel the work."
    }
}

/// The parts of the Fuel hero in the order VoiceOver reads them.
public enum FuelHeroElement: Int, CaseIterable, Sendable {
    case weekStrip
    case statement
    case plate
    case details

    /// VoiceOver reads higher priorities first.
    public var sortPriority: Double {
        Double(Self.allCases.count - rawValue)
    }
}

/// The text summary of the targets that sit under the Fuel hero's plate ring.
public enum FuelHeroSummary {
    public static func details(
        proteinG: Double,
        carbsG: Double,
        fatG: Double,
        fibreG: Double,
        fluidMl: Double
    ) -> String {
        "Protein \(grams(proteinG)), carbohydrate \(grams(carbsG)), fat \(grams(fatG)), "
            + "fibre \(grams(fibreG)), fluid \(Formatters.formatFluid(millilitres: fluidMl))."
    }

    private static func grams(_ value: Double) -> String {
        "\(Int(value.rounded())) g"
    }
}
