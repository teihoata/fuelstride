import Foundation
import FuelstrideKit
@testable import Fuelstride

enum TestFixtures {
    static let today = "2026-12-21"
    static let now: Date = Formatters.parseISODateTime("2026-12-20T19:00:00Z")
        ?? Date(timeIntervalSince1970: 0)

    static func decode<Value: Decodable>(_ type: Value.Type, from json: String) throws -> Value {
        try StrictJSONDecoder().decode(type, from: Data(json.utf8))
    }

    static func stream<Value: Sendable>(_ values: [Loadable<Value>]) -> AsyncStream<Loadable<Value>> {
        AsyncStream { continuation in
            for value in values {
                continuation.yield(value)
            }
            continuation.finish()
        }
    }

    static func me(displayName: String = "Alex Tane", energyUnit: String = "kJ") throws -> MeResponse {
        let json = """
        {
          "user": {
            "id": "user-1",
            "email": "alex.tane@example.test",
            "createdAt": "2026-12-01T08:00:00Z"
          },
          "profile": {
            "userId": "user-1",
            "displayName": "\(displayName)",
            "birthYear": 1990,
            "sex": "unspecified",
            "heightCm": 175,
            "weightKg": 72.5,
            "timeZone": "Pacific/Auckland",
            "locale": "en-NZ",
            "energyUnit": "\(energyUnit)",
            "dietary": {
              "pattern": "omnivore",
              "allergens": ["peanuts"],
              "dislikes": ["coriander"],
              "cookingSkill": "confident",
              "maxWeeknightMinutes": 30
            },
            "householdSize": 2,
            "weeklyGroceryBudgetCents": 18000
          }
        }
        """
        return try decode(MeResponse.self, from: json)
    }

    static func daily(
        date: String = today,
        sleepS: String = "28800",
        hrvMs: String = "62",
        restingHr: String = "48",
        load: Double = 85,
        readiness: String? = nil
    ) throws -> DailyResponse {
        let readinessJSON = readiness
            ?? """
            {
              "status": "ok",
              "score": 78,
              "drivers": [
                {"key": "hrv", "contribution": 15},
                {"key": "resting_hr", "contribution": 10},
                {"key": "sleep", "contribution": 8},
                {"key": "load", "contribution": -5}
              ]
            }
            """
        let json = """
        {
          "from": "\(date)",
          "to": "\(date)",
          "days": [
            {
              "date": "\(date)",
              "sleepS": \(sleepS),
              "restingHr": \(restingHr),
              "hrvMs": \(hrvMs),
              "steps": 8420,
              "activeEnergyKJ": 3200,
              "weightKg": 72.4,
              "load": \(load),
              "readiness": \(readinessJSON)
            }
          ]
        }
        """
        return try decode(DailyResponse.self, from: json)
    }

    static func dailySeries(days: [(date: String, load: Double)]) throws -> DailyResponse {
        let entries = days.map { day in
            """
            {
              "date": "\(day.date)",
              "sleepS": null,
              "restingHr": null,
              "hrvMs": null,
              "steps": null,
              "activeEnergyKJ": null,
              "weightKg": null,
              "load": \(day.load),
              "readiness": null
            }
            """
        }.joined(separator: ",")
        let from = days.first?.date ?? today
        let to = days.last?.date ?? today
        let json = """
        {"from": "\(from)", "to": "\(to)", "days": [\(entries)]}
        """
        return try decode(DailyResponse.self, from: json)
    }

    static func plan(
        workoutDate: String = today,
        status: String = "planned",
        completedWorkoutId: String? = nil
    ) throws -> TrainingPlan {
        let completedKey = completedWorkoutId.map { ",\n              \"completedWorkoutId\": \"\($0)\"" } ?? ""
        let json = """
        {
          "id": "plan-1",
          "userId": "user-1",
          "goalId": "goal-1",
          "status": "active",
          "startDate": "2026-12-21",
          "weeks": [
            {
              "index": 1,
              "focus": "Base building",
              "plannedLoad": 320,
              "days": [
                {
                  "id": "planned-1",
                  "date": "\(workoutDate)",
                  "sport": "run",
                  "title": "Threshold intervals",
                  "purpose": "Build lactate threshold",
                  "durationMin": 50,
                  "intensity": "threshold",
                  "steps": [
                    {
                      "description": "Threshold intervals",
                      "durationMin": 8,
                      "distanceM": 1600,
                      "target": "4:20-4:30 /km",
                      "repeats": 4
                    }
                  ],
                  "status": "\(status)"\(completedKey)
                }
              ]
            }
          ],
          "rationale": "A progressive four-week build with a cutback every fourth week.",
          "generatedBy": {
            "model": "claude-opus-5-5",
            "at": "2026-12-20T09:00:00Z"
          }
        }
        """
        return try decode(TrainingPlan.self, from: json)
    }

    static func workout(
        id: String = "workout-1",
        startTime: String = "2026-12-20T19:00:00Z",
        source: String = "garmin"
    ) throws -> Workout {
        let origin: String
        if source == "garmin" {
            origin = "\"originApp\": \"Garmin Connect\", \"originDevice\": \"Forerunner 265\","
        } else {
            origin = "\"originApp\": null, \"originDevice\": null,"
        }
        let json = """
        {
          "id": "\(id)",
          "userId": "user-1",
          "source": "\(source)",
          "sourceRecordId": "\(id)-record",
          \(origin)
          "sport": "run",
          "startTime": "\(startTime)",
          "endTime": "2026-12-20T19:52:00Z",
          "durationS": 3120,
          "movingS": 3060,
          "distanceM": 10000,
          "elevationGainM": 85,
          "energyKJ": 2600,
          "avgHr": 152,
          "maxHr": 174,
          "avgPowerW": 245,
          "normPowerW": 252,
          "avgCadence": 176,
          "hrZoneSeconds": [600, 1200, 900, 300, 0],
          "rpe": 6,
          "load": 85,
          "notes": "Felt strong on the hills."
        }
        """
        return try decode(Workout.self, from: json)
    }

    static func proposal(
        id: String = "proposal-1",
        kind: String = "training_plan",
        status: String = "pending",
        summary: String = "A four-week threshold block with a cutback week.",
        payload: String = "{}"
    ) throws -> Proposal {
        let json = """
        {
          "id": "\(id)",
          "userId": "user-1",
          "kind": "\(kind)",
          "payload": \(payload),
          "summary": "\(summary)",
          "status": "\(status)",
          "createdBy": "generator"
        }
        """
        return try decode(Proposal.self, from: json)
    }

    static func proposalsPage(_ proposals: [Proposal]) -> ProposalListResponse {
        ProposalListResponse(items: proposals, nextCursor: nil)
    }
}
