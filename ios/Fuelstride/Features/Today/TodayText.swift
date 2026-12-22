import Foundation
import FuelstrideDesign
import FuelstrideKit

/// Small presentation rules for Today.
enum TodayText {
    /// The hero's energy follows the day: hard and long days are Fuel, rest is Dusk.
    static func heroEnergy(_ dayType: DayType?) -> Energy {
        switch dayType {
        case .rest: .dusk
        case .hard, .long: .fuel
        case .easy, nil: .stride
        }
    }

    /// Where a waiting proposal is reviewed.
    static func tab(for kind: ProposalKind?) -> AppTab {
        switch kind {
        case .trainingPlan, .planAdjustment: .train
        case .mealPlan, .groceryList, nil: .coach
        }
    }

    /// The date above the hero, such as "Tuesday 22/12/2026".
    static func eyebrowDate(_ isoDate: String) -> String {
        let parser = DateFormatter()
        parser.locale = Locale(identifier: "en_US_POSIX")
        parser.timeZone = TimeZone(identifier: "UTC")
        parser.dateFormat = "yyyy-MM-dd"
        guard let date = parser.date(from: isoDate) else { return TrainingFormat.dateText(isoDate) }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_NZ")
        formatter.timeZone = parser.timeZone
        formatter.dateFormat = "EEEE dd/MM/yyyy"
        return formatter.string(from: date)
    }

    /// The hour of the day in New Zealand.
    static func hour(of date: Date) -> Int {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Formatters.pacificAuckland
        return calendar.component(.hour, from: date)
    }

    /// Splits "11,500 kJ" so the number can be set large and the unit small.
    static func valueAndUnit(_ text: String) -> (value: String, unit: String) {
        guard let space = text.lastIndex(of: " ") else { return (text, "") }
        return (String(text[..<space]), String(text[text.index(after: space)...]))
    }
}
