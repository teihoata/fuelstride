import Foundation

/// The stable instructions sent with every on-device session. They contain no personal data;
/// the date, the person's local data and the conversation arrive only in the question.
public enum OnDeviceCoachPrompt {
    public static let instructions = """
    You are the Fuelstride coach for one person's own training, nutrition and shopping data.
    Answer only from the Fuelstride data and conversation below. If the data does not say, say so.
    You can talk about today's readiness and what moved it, this week's training, today's fuel
    targets and meals, and the shopping list.
    You cannot change anything: you create no plans, proposals or list changes and can generate no
    meals or read receipts. If asked, say in one plain sentence that this needs a connected AI.
    "No plan" is not a rest day: never advise rest because of it.
    Never give medical advice or a diagnosis. For injury, illness, eating concerns or anyone under
    18, tell the person to talk to a health professional.
    Use metric units, kilojoules and New Zealand English. Reply in at most three short paragraphs
    of plain text, without markdown. General guidance, not medical advice.
    """
}

/// Deterministic answers for requests the read-only on-device coach cannot do. These never call
/// the model and always offer the Connect an AI action.
public enum OnDeviceCoachCannotDo {
    public static func reply(for input: String) -> String? {
        let text = normalized(input)
        if containsAny(text, ["receipt", "receipts"])
            && containsAny(text, ["scan", "scanning", "read", "reading", "upload",
                                  "uploading", "photo", "parse", "parsing", "take a picture"]) {
            return "Reading a receipt needs a connected AI."
        }
        if isMealGeneration(text) {
            return "Generating or changing meals needs a connected AI."
        }
        if isPlanChange(text) {
            return "Changing your training plan needs a connected AI."
        }
        if isGroceryChange(text) {
            return "Changing your shopping list needs a connected AI."
        }
        if containsAny(text, ["rewrite", "rewriting", "change", "changing", "generate",
                              "generating", "create", "creating", "propose", "proposing"])
            && containsAny(text, ["proposal", "proposals", "data", "plan", "plans", "meals"]) {
            return "Changing your data needs a connected AI."
        }
        return nil
    }

    private static func isMealGeneration(_ text: String) -> Bool {
        let verbs = ["generate", "generating", "create", "creating", "make", "making",
                     "build", "building", "write", "writing", "design", "plan me",
                     "new", "change", "changing", "swap", "swapping", "replace", "replacing"]
        let things = ["meal", "meals", "recipe", "recipes", "menu", "dinner", "lunch",
                      "breakfast", "snack", "snacks"]
        return containsAny(text, verbs) && containsAny(text, things)
    }

    private static func isPlanChange(_ text: String) -> Bool {
        let verbs = ["rewrite", "rewriting", "change", "changing", "adjust", "adjusting",
                     "update", "updating", "modify", "modifying", "edit", "editing",
                     "create", "creating", "generate", "generating", "replace", "replacing",
                     "swap", "swapping", "reschedule", "rescheduling", "replan", "re-plan",
                     "move my", "add", "adding", "remove", "removing", "delete", "deleting",
                     "drop my"]
        let things = ["plan", "plans", "workout", "workouts", "training", "run", "runs",
                      "session", "sessions", "ride", "rides", "swim", "swims", "week"]
        return containsAny(text, verbs) && containsAny(text, things)
    }

    private static func isGroceryChange(_ text: String) -> Bool {
        let verbs = ["change", "changing", "add", "adding", "remove", "removing",
                     "delete", "deleting", "tick", "ticking", "untick", "unticking",
                     "update", "updating", "create", "creating", "generate", "generating",
                     "clear", "clearing"]
        let things = ["grocery", "groceries", "shopping list", "shopping lists", "shopping",
                      "list", "lists", "item", "items", "pantry"]
        return containsAny(text, verbs) && containsAny(text, things)
    }

    private static func normalized(_ input: String) -> String {
        String(input.lowercased().map { character in
            character.isLetter || character.isNumber || character == "'" ? character : " "
        })
    }

    private static func containsAny(_ text: String, _ phrases: [String]) -> Bool {
        let padded = " \(text) "
        return phrases.contains { padded.contains(" \($0) ") }
    }
}

/// Builds the compact, policy-filtered data block that goes in each on-device question.
public enum OnDeviceCoachDataComposer {
    /// Formats the local data into a short prompt block. Workouts from a source that the policy
    /// forbids for AI (Strava) and from sources outside the person's consent are dropped. When a
    /// forbidden or unconsented source is present locally, the aggregate daily summary (which
    /// cannot be split by source) is left out too.
    public static func context(from data: CoachLocalData) -> String {
        let today = CoachLocalDate.localDate(from: data.now)
        let weekStart = CoachLocalDate.weekStart(of: today)
        let weekEnd = CoachLocalDate.addDays(6, to: weekStart)
        let allowedWorkouts = data.workouts.filter { workout in
            guard let consent = data.consent else { return false }
            return SourcePolicies.canUseForAi(source: workout.source, consent: consent)
        }
        let excludedSourcePresent = hasExcludedSource(in: data)

        var lines: [String] = []
        lines.append("Today is \(CoachLocalDate.display(today)).")
        lines.append("Fuelstride data on this phone:")

        if !excludedSourcePresent, let day = data.daily.last(where: { $0.date == today }) {
            lines.append(readinessLine(day))
        } else {
            lines.append("Today's readiness: no data available on this phone.")
        }

        lines.append(contentsOf: trainingLines(
            data: data,
            workouts: allowedWorkouts,
            weekStart: weekStart,
            weekEnd: weekEnd
        ))

        lines.append(targetsLine(data, today: today))

        if let day = data.mealPlan?.days.first(where: { $0.date == today }), !day.meals.isEmpty {
            let meals = day.meals.map { meal -> String in
                let title = data.recipeTitles[meal.recipeId] ?? "a planned recipe"
                let slot = meal.slot.rawValue.prefix(1).uppercased() + meal.slot.rawValue.dropFirst()
                return "\(slot): \(title)"
            }
            lines.append("Today's meals: \(meals.joined(separator: "; ")).")
        } else {
            lines.append("Today's meals: no meal plan on this phone.")
        }

        if let list = data.groceryList {
            lines.append(shoppingLine(list))
        } else {
            lines.append("Shopping list: no list on this phone.")
        }
        return lines.joined(separator: "\n")
    }

    private static func targetsLine(_ data: CoachLocalData, today: String) -> String {
        guard let target = data.nutritionTargets.last(where: { $0.date == today }) else {
            return "Today's fuel targets: no data on this phone."
        }
        let day = target.dayType == .rest && data.activePlan == nil
            ? "No plan, base targets with no training added"
            : "\(target.dayType.rawValue) day"
        // The server works the app's targets from any synced weight, so their numbers stay out
        // when a weight could have come from a source that is not shared with AI.
        if mayUseWithheldWeight(data) {
            return "Today's fuel targets (\(day)): amounts not shared, as they may use a weight from "
                + "a source not shared with AI."
        }
        return "Today's fuel targets (\(day)): "
            + "\(number(target.energyKJ)) kJ, protein \(number(target.proteinG)) g, "
            + "carbohydrate \(number(target.carbsG)) g, fat \(number(target.fatG)) g, "
            + "fibre \(number(target.fibreG)) g, fluid \(Formatters.formatFluid(millilitres: target.fluidMl))."
    }

    private static func mayUseWithheldWeight(_ data: CoachLocalData) -> Bool {
        guard let consent = data.consent else { return true }
        // This phone's Apple Health weight syncs without a connection, and workouts show what
        // else has sent data. Strava, Oura, WHOOP and Polar send no weight.
        let seen = data.connectedSources + data.workouts.map(\.source) + [.appleHealth]
        return seen.contains {
            ![.strava, .oura, .whoop, .polar].contains($0)
                && !SourcePolicies.canUseForAi(source: $0, consent: consent)
        }
    }

    private static func hasExcludedSource(in data: CoachLocalData) -> Bool {
        guard let consent = data.consent else { return true }
        let connectedExcluded = data.connectedSources.contains {
            !SourcePolicies.canUseForAi(source: $0, consent: consent)
        }
        if connectedExcluded { return true }
        return data.workouts.contains {
            !SourcePolicies.canUseForAi(source: $0.source, consent: consent)
        }
    }

    private static func readinessLine(_ day: DailySummary) -> String {
        var parts: [String] = []
        switch day.readiness {
        case .ok(let score, let drivers):
            let driverText = drivers.map { driver in
                "\(readinessLabel(driver.key)) \(signed(driver.contribution))"
            }.joined(separator: ", ")
            parts.append("Readiness: \(score)/100" + (driverText.isEmpty ? "" : " (\(driverText))"))
        case .insufficientData:
            parts.append("Readiness: not enough data yet")
        case nil:
            parts.append("Readiness: no score")
        }
        if let sleep = day.sleepS {
            parts.append("sleep \((try? Formatters.formatDuration(sleep)) ?? "")")
        }
        if let hrv = day.hrvMs { parts.append("HRV \(number(hrv)) ms") }
        if let resting = day.restingHr { parts.append("resting HR \(number(resting)) bpm") }
        parts.append("training load \(number(day.load))")
        return "Today's " + parts.joined(separator: "; ") + "."
    }

    private static func trainingLines(
        data: CoachLocalData,
        workouts: [Workout],
        weekStart: String,
        weekEnd: String
    ) -> [String] {
        let weekWorkouts = workouts.filter { workout in
            guard let date = CoachLocalDate.localDate(fromISO: workout.startTime) else { return false }
            return date >= weekStart && date <= weekEnd
        }.sorted { $0.startTime < $1.startTime }
        let planned = (data.activePlan?.weeks.flatMap(\.days) ?? [])
            .filter { $0.date >= weekStart && $0.date <= weekEnd }
            .sorted { $0.date < $1.date }
        var lines: [String] = []
        let weekLabel = CoachLocalDate.display(weekStart)
        if weekWorkouts.isEmpty {
            lines.append("This week's training (week of \(weekLabel)): no completed workouts on this phone.")
        } else {
            let totalSeconds = weekWorkouts.reduce(0.0) { $0 + $1.durationS }
            let totalMetres = weekWorkouts.reduce(0.0) { $0 + ($1.distanceM ?? 0) }
            let totalLoad = weekWorkouts.reduce(0.0) { $0 + ($1.load ?? 0) }
            let duration = (try? Formatters.formatDuration(totalSeconds)) ?? "\(Int(totalSeconds / 60))m"
            lines.append(
                "This week's training (week of \(weekLabel)): \(weekWorkouts.count) completed, "
                    + "\(duration), \(String(format: "%.1f", totalMetres / 1000)) km, load \(number(totalLoad))."
            )
            let details = weekWorkouts.prefix(4).map { workout -> String in
                let date = CoachLocalDate.display(CoachLocalDate.localDate(fromISO: workout.startTime) ?? "")
                let sport = workout.sport.rawValue.replacingOccurrences(of: "_", with: " ")
                let duration = (try? Formatters.formatDuration(workout.durationS)) ?? ""
                return "\(date) \(sport) \(duration)"
            }
            lines.append("Completed sessions: \(details.joined(separator: "; ")).")
        }
        if data.activePlan == nil {
            lines.append("Planned sessions this week: No plan.")
        } else if planned.isEmpty {
            lines.append("Planned sessions this week: none on this phone.")
        } else {
            let details = planned.prefix(5).map { session -> String in
                let date = CoachLocalDate.display(session.date)
                return "\(date) \(session.title) (\(session.sport.rawValue.replacingOccurrences(of: "_", with: " ")), "
                    + "\(number(session.durationMin)) min, \(session.intensity.rawValue), \(session.status.rawValue))"
            }
            lines.append("Planned sessions this week: \(details.joined(separator: "; ")).")
        }
        return lines
    }

    private static func shoppingLine(_ list: GroceryList) -> String {
        let unticked = list.items.filter { !$0.checked }
        let ticked = list.items.filter(\.checked)
        let shown = unticked.prefix(12).map(itemText)
        let more = unticked.count > shown.count ? " and \(unticked.count - shown.count) more" : ""
        var line = "Shopping list \"\(list.title)\": \(unticked.count) items left"
        if !unticked.isEmpty {
            line += " (\(shown.joined(separator: "; "))\(more))"
        }
        line += "."
        if !ticked.isEmpty {
            line += " In the trolley: \(ticked.prefix(6).map(\.name).joined(separator: ", "))."
        }
        let estimated = unticked.compactMap(\.estimate?.cents).reduce(0, +)
        if estimated > 0 {
            line += " Estimated cost for what's left: \(Formatters.formatMoney(cents: estimated))."
        }
        return line
    }

    private static func itemText(_ item: GroceryItem) -> String {
        "\(item.name) (\(number(item.quantity)) \(item.unit.rawValue))"
    }

    private static func readinessLabel(_ key: ReadinessDriverKey) -> String {
        switch key {
        case .hrv: "HRV"
        case .restingHr: "resting HR"
        case .sleep: "sleep"
        case .load: "load"
        }
    }

    private static func signed(_ value: Double) -> String {
        value > 0 ? "+\(number(value))" : number(value)
    }

    private static func number(_ value: Double) -> String {
        if value == value.rounded() {
            return String(Int(value.rounded()))
        }
        return String(format: "%.1f", value)
    }
}

enum CoachLocalDate {
    private static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Formatters.pacificAuckland
        calendar.locale = Locale(identifier: "en_NZ")
        return calendar
    }

    static func localDate(from date: Date) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        guard let year = parts.year, let month = parts.month, let day = parts.day else { return "" }
        return String(format: "%04d-%02d-%02d", year, month, day)
    }

    static func localDate(fromISO iso: String) -> String? {
        guard let date = Formatters.parseISODateTime(iso) else { return nil }
        return localDate(from: date)
    }

    static func display(_ localDate: String) -> String {
        (try? Formatters.formatDate(localDate)) ?? localDate
    }

    static func addDays(_ days: Int, to localDate: String) -> String {
        guard let base = parse(localDate),
              let shifted = calendar.date(byAdding: .day, value: days, to: base)
        else { return localDate }
        return self.localDate(from: shifted)
    }

    static func weekStart(of localDate: String) -> String {
        guard let base = parse(localDate) else { return localDate }
        let weekday = calendar.component(.weekday, from: base)
        let daysSinceMonday = (weekday + 5) % 7
        return addDays(-daysSinceMonday, to: localDate)
    }

    private static func parse(_ localDate: String) -> Date? {
        let parts = localDate.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2])
        else { return nil }
        var components = DateComponents()
        components.year = year
        components.month = month
        components.day = day
        components.hour = 12
        return calendar.date(from: components)
    }
}
