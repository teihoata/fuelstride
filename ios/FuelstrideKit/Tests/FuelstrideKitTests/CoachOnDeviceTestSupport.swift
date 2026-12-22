import Foundation
import Testing
@testable import FuelstrideKit

func decodeFixture<Value: Decodable>(_ type: Value.Type, _ json: String) throws -> Value {
    try StrictJSONDecoder().decode(type, from: Data(json.utf8))
}

func makeCoachConsent(
    aiProcessing: Bool = true,
    sources: [SourceId] = [.appleHealth]
) throws -> Consent {
    let sourceText = sources.map { "\"\($0.rawValue)\"" }.joined(separator: ",")
    return try decodeFixture(Consent.self, """
    {
      "userId": "u1",
      "aiProcessing": \(aiProcessing ? "true" : "false"),
      "aiSources": [\(sourceText)],
      "grantedAt": "2026-12-01T08:05:00Z"
    }
    """)
}

func makeCoachWorkout(
    id: String,
    source: SourceId,
    start: String,
    end: String,
    sport: String = "run",
    distanceM: Double? = 5000,
    durationS: Double = 1800
) throws -> Workout {
    let distance = distanceM.map { "\($0)" } ?? "null"
    return try decodeFixture(Workout.self, """
    {
      "id": "\(id)",
      "userId": "u1",
      "source": "\(source.rawValue)",
      "sourceRecordId": "rec-\(id)",
      "originApp": null,
      "originDevice": null,
      "sport": "\(sport)",
      "startTime": "\(start)",
      "endTime": "\(end)",
      "durationS": \(durationS),
      "movingS": null,
      "distanceM": \(distance),
      "elevationGainM": null,
      "energyKJ": null,
      "avgHr": null,
      "maxHr": null,
      "avgPowerW": null,
      "normPowerW": null,
      "avgCadence": null,
      "hrZoneSeconds": null,
      "rpe": null,
      "load": 42,
      "notes": null
    }
    """)
}

func makeCoachDaily(date: String = "2026-12-22") throws -> DailySummary {
    try decodeFixture(DailySummary.self, """
    {
      "date": "\(date)",
      "sleepS": 28800,
      "restingHr": 48,
      "hrvMs": 62,
      "steps": 8420,
      "activeEnergyKJ": 3200,
      "weightKg": 72.4,
      "load": 85,
      "readiness": {
        "status": "ok",
        "score": 78,
        "drivers": [
          { "key": "hrv", "contribution": 15 },
          { "key": "resting_hr", "contribution": 10 },
          { "key": "sleep", "contribution": 8 },
          { "key": "load", "contribution": -5 }
        ]
      }
    }
    """)
}

func makeCoachTargets(date: String = "2026-12-22") throws -> NutritionTargets {
    try decodeFixture(NutritionTargets.self, """
    {
      "date": "\(date)",
      "dayType": "hard",
      "energyKJ": 12300,
      "proteinG": 120,
      "carbsG": 320,
      "fatG": 70,
      "fibreG": 35,
      "fluidMl": 2500
    }
    """)
}

func makeCoachMealPlan(date: String = "2026-12-22") throws -> MealPlan {
    try decodeFixture(MealPlan.self, """
    {
      "id": "mp1",
      "userId": "u1",
      "weekStart": "2026-12-21",
      "status": "active",
      "days": [
        {
          "date": "\(date)",
          "meals": [
            { "slot": "breakfast", "recipeId": "r1", "servings": 1 },
            { "slot": "dinner", "recipeId": "r2", "servings": 2 }
          ]
        }
      ]
    }
    """)
}

func makeCoachGroceryList() throws -> GroceryList {
    try decodeFixture(GroceryList.self, """
    {
      "id": "g1",
      "userId": "u1",
      "mealPlanId": "mp1",
      "title": "Week of 21/12/2026",
      "retailer": "paknsave",
      "items": [
        {
          "id": "i1",
          "name": "Rolled oats",
          "quantity": 500,
          "unit": "g",
          "grams": 500,
          "aisle": "pantry",
          "checked": false,
          "fromRecipeIds": [],
          "version": 1,
          "estimate": {
            "cents": 450,
            "basis": "own_price",
            "observedAt": "2026-12-12T10:30:00Z",
            "retailer": "woolworths_nz"
          }
        },
        {
          "id": "i2",
          "name": "Bananas",
          "quantity": 6,
          "unit": "each",
          "grams": null,
          "aisle": "produce",
          "checked": true,
          "fromRecipeIds": [],
          "version": 1,
          "estimate": null
        }
      ]
    }
    """)
}

func makeCoachPlan() throws -> TrainingPlan {
    try decodeFixture(TrainingPlan.self, """
    {
      "id": "p1",
      "userId": "u1",
      "goalId": "g1",
      "status": "active",
      "startDate": "2026-12-21",
      "weeks": [
        {
          "index": 1,
          "focus": "Base building",
          "plannedLoad": 320,
          "days": [
            {
              "id": "w1",
              "date": "2026-12-22",
              "sport": "run",
              "title": "Threshold intervals",
              "purpose": "Build lactate threshold",
              "durationMin": 50,
              "intensity": "threshold",
              "steps": [],
              "status": "planned",
              "completedWorkoutId": null
            }
          ]
        }
      ],
      "rationale": "Build steadily.",
      "generatedBy": { "model": "test", "at": "2026-12-20T09:00:00Z" }
    }
    """)
}

func makeCoachLocalData(
    consent: Consent?,
    now: Date = Date(timeIntervalSince1970: 1_797_897_600),
    includeStrava: Bool = false
) throws -> CoachLocalData {
    var workouts = [
        try makeCoachWorkout(
            id: "w-ok",
            source: .appleHealth,
            start: "2026-12-21T18:00:00Z",
            end: "2026-12-21T18:30:00Z"
        )
    ]
    var connections: [SourceId] = [.appleHealth]
    if includeStrava {
        workouts.append(try makeCoachWorkout(
            id: "w-strava",
            source: .strava,
            start: "2026-12-22T18:00:00Z",
            end: "2026-12-22T18:45:00Z"
        ))
        connections.append(.strava)
    }
    return CoachLocalData(
        consent: consent,
        now: now,
        daily: [try makeCoachDaily()],
        workouts: workouts,
        activePlan: try makeCoachPlan(),
        nutritionTargets: [try makeCoachTargets()],
        mealPlan: try makeCoachMealPlan(),
        recipeTitles: ["r1": "Overnight oats with berries", "r2": "Chicken rice bowl"],
        groceryList: try makeCoachGroceryList(),
        connectedSources: connections
    )
}

final class FakeCoachDataProvider: CoachLocalDataProvider, @unchecked Sendable {
    var data: CoachLocalData

    init(data: CoachLocalData) {
        self.data = data
    }

    func loadLocalData(now: Date) async -> CoachLocalData {
        data
    }
}

final class FakeCoachRuntime: OnDeviceCoachRuntime, @unchecked Sendable {
    var availability: OnDeviceCoachAvailability = .available
    var contextSize: Int
    var sessionsCreated = 0
    var instructions: [String] = []
    var prompts: [String] = []
    var tokenCountCalls = 0
    var defaultReply = "Here is your answer."
    var streamScripts: [() -> AsyncThrowingStream<String, Error>] = []

    init(contextSize: Int = 4000) {
        self.contextSize = contextSize
    }

    func tokenCount(for text: String) async -> Int {
        tokenCountCalls += 1
        let words = text.split { $0.isWhitespace || $0.isNewline }
        return max(1, words.count)
    }

    func makeSession(instructions: String) -> any OnDeviceCoachSession {
        sessionsCreated += 1
        self.instructions.append(instructions)
        return FakeCoachSession(runtime: self)
    }

    func nextStream(for prompt: String) -> AsyncThrowingStream<String, Error> {
        prompts.append(prompt)
        if !streamScripts.isEmpty {
            return streamScripts.removeFirst()()
        }
        let reply = defaultReply
        return AsyncThrowingStream { continuation in
            for word in reply.split(separator: " ") {
                continuation.yield(word + " ")
            }
            continuation.finish()
        }
    }
}

final class FakeCoachSession: OnDeviceCoachSession, @unchecked Sendable {
    private let runtime: FakeCoachRuntime

    init(runtime: FakeCoachRuntime) {
        self.runtime = runtime
    }

    func streamResponse(to prompt: String) -> AsyncThrowingStream<String, Error> {
        runtime.nextStream(for: prompt)
    }
}

func coachStream(_ parts: [String], error: Error? = nil) -> () -> AsyncThrowingStream<String, Error> {
    {
        AsyncThrowingStream { continuation in
            for part in parts {
                continuation.yield(part)
            }
            if let error {
                continuation.finish(throwing: error)
            } else {
                continuation.finish()
            }
        }
    }
}
