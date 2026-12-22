import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@Suite struct FuelFormattingTests {
    @Test func calendarFindsMondaysAndWeekDates() {
        #expect(FuelCalendar.weekStart(for: "2026-12-21") == "2026-12-21")
        #expect(FuelCalendar.weekStart(for: "2026-12-23") == "2026-12-21")
        #expect(FuelCalendar.weekStart(for: "2026-12-27") == "2026-12-21")
        #expect(FuelCalendar.addDays(6, to: "2026-12-21") == "2026-12-27")
        #expect(FuelCalendar.addDays(1, to: "2026-12-31") == "2027-01-01")
        #expect(FuelCalendar.addDays(-1, to: "2027-01-01") == "2026-12-31")
        #expect(FuelCalendar.addDays(1, to: "not-a-date") == "not-a-date")
        #expect(FuelCalendar.weekDates(from: "2026-12-21") == [
            "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24",
            "2026-12-25", "2026-12-26", "2026-12-27"
        ])
    }

    @Test func calendarFormatsLocalDates() {
        #expect(FuelCalendar.weekdayShort("2026-12-21") == "Mon")
        #expect(FuelCalendar.weekdayShort("bad").isEmpty)
        #expect(FuelCalendar.dayNumber("2026-12-21") == 21)
        #expect(FuelCalendar.dayNumber("bad") == 0)
        #expect(FuelCalendar.displayDate("2026-12-21") == "21/12/2026")
    }

    @Test func todayUsesPacificAuckland() throws {
        let formatter = ISO8601DateFormatter()
        let moment = try #require(formatter.date(from: "2026-12-20T12:00:00Z"))
        #expect(FuelCalendar.today(now: moment) == "2026-12-21")
    }

    @Test func recipeScalingMultipliesAndFormats() {
        #expect(FuelRecipeScaling.scale(quantity: 80, baseServings: 2, servings: 4) == 160)
        #expect(FuelRecipeScaling.scale(quantity: 80, baseServings: 2, servings: 1) == 40)
        #expect(FuelRecipeScaling.scale(quantity: 80, baseServings: 0, servings: 4) == 80)
        #expect(FuelRecipeScaling.amount(quantity: 80, unit: .gram, baseServings: 2, servings: 4) == "160 g")
        #expect(FuelRecipeScaling.amount(quantity: 4, unit: .each, baseServings: 2, servings: 2) == "4 each")
        #expect(FuelRecipeScaling.amount(quantity: 1, unit: .cup, baseServings: 2, servings: 2) == "1 cup")
        #expect(FuelRecipeScaling.amount(quantity: 1, unit: .tsp, baseServings: 2, servings: 2) == "1 tsp")
        #expect(FuelRecipeScaling.amount(quantity: 1, unit: .tbsp, baseServings: 2, servings: 2) == "1 tbsp")
        #expect(FuelRecipeScaling.amount(quantity: 250, unit: .ml, baseServings: 2, servings: 4) == "500 ml")
    }

    @Test func measuresFormatForDisplay() {
        let energy = FuelFormat.energy(11500, unit: .kJ)
        #expect(energy == FuelMeasure(value: "11,500", unit: "kJ"))
        let kilocalories = FuelFormat.energy(4184, unit: .kcal)
        #expect(kilocalories == FuelMeasure(value: "1,000", unit: "kcal"))
        #expect(FuelFormat.grams(135) == FuelMeasure(value: "135", unit: "g"))
        #expect(FuelFormat.fluid(3000) == FuelMeasure(value: "3.0", unit: "L"))
        #expect(FuelFormat.fluid(250) == FuelMeasure(value: "250", unit: "ml"))
        #expect(FuelFormat.minutes(10) == "10 min")
        #expect(FuelFormat.servings(1) == "1 serving")
        #expect(FuelFormat.servings(2) == "2 servings")
        #expect(FuelFormat.servings(1.5) == "1.5 servings")
    }

    @Test func copyCoversEveryEnumCase() {
        for dayType in DayType.allCases {
            #expect(!FuelCopy.dayTypeTitle(dayType).isEmpty)
            #expect(!FuelCopy.dayTypeExplanation(dayType).isEmpty)
        }
        for pattern in DietaryPattern.allCases {
            #expect(!FuelCopy.dietaryPattern(pattern).isEmpty)
        }
        for skill in CookingSkill.allCases {
            #expect(!FuelCopy.cookingSkill(skill).isEmpty)
        }
        for allergen in Allergen.allCases {
            #expect(!FuelCopy.allergen(allergen).isEmpty)
        }
        for slot in MealSlot.allCases {
            #expect(!slot.fuelTitle.isEmpty)
        }
        for unit in QuantityUnit.allCases {
            #expect(!unit.fuelUnitLabel.isEmpty)
        }
        #expect(FuelCopy.listOrNone([]) == "None")
        #expect(FuelCopy.listOrNone(["coriander", "olives"]) == "coriander, olives")
        #expect(FuelCopy.dayTypeTitle(.rest) == "Rest day")
        #expect(FuelCopy.dayTypeTitle(.easy) == "Easy day")
        #expect(FuelCopy.dayTypeTitle(.hard) == "Hard day")
        #expect(FuelCopy.dayTypeTitle(.long) == "Long day")
    }

    @Test func reviewAndPreferencesDeriveDisplayText() {
        let preferences = FuelWeekPreferences(
            weekStart: "2026-12-21",
            pattern: .vegetarian,
            allergens: [],
            dislikes: [],
            cookingSkill: .basic,
            maxWeeknightMinutes: 20,
            householdSize: 1
        )
        #expect(preferences.weekTitle == "Week of 21/12/2026")
        #expect(preferences.allergensText == "None")
        #expect(preferences.dislikesText == "None")
        #expect(preferences.patternText == "Vegetarian")
        #expect(preferences.cookingSkillText == "Basic")
        #expect(FuelTestData.review().weekTitle == "Week of 21/12/2026")
        #expect(FuelTestData.weekSummary.title == "Week of 21/12/2026")
        #expect(FuelCopy.dayTypeTitle(.easy) == "Easy day")
    }
}
