import Foundation
import FuelstrideKit
@testable import Fuelstride

enum TestTrainFixtures {
    static func currentGoal() throws -> GoalCurrentResponse {
        let json = """
        {
          "goal": {
              "id": "goal-1",
              "userId": "user-1",
              "kind": "event",
              "title": "Auckland Half Marathon",
              "sport": "run",
              "targetDate": "2027-04-18",
              "availability": {
                "daysPerWeek": 4,
                "minutesPerDay": [45, 0, 60, 0, 45, 90, 0]
              },
              "constraints": ["No running on Mondays"],
              "status": "active"
            }
        }
        """
        return try TestFixtures.decode(GoalCurrentResponse.self, from: json)
    }

    static func targets() throws -> NutritionTargetsResponse {
        let json = """
        {
          "from": "2026-12-21",
          "to": "2026-12-21",
          "targets": [
            {
              "date": "2026-12-21",
              "dayType": "hard",
              "energyKJ": 11500,
              "proteinG": 135,
              "carbsG": 420,
              "fatG": 95,
              "fibreG": 35,
              "fluidMl": 3000
            }
          ]
        }
        """
        return try TestFixtures.decode(NutritionTargetsResponse.self, from: json)
    }

    static func mealPlan() throws -> MealPlan {
        let json = """
        {
          "id": "meal-plan-1",
          "userId": "user-1",
          "weekStart": "2026-12-21",
          "status": "active",
          "days": [
            {
              "date": "2026-12-21",
              "meals": [
                {"slot": "breakfast", "recipeId": "recipe-1", "servings": 1},
                {"slot": "snack", "recipeId": "recipe-1", "servings": 1}
              ]
            }
          ]
        }
        """
        return try TestFixtures.decode(MealPlan.self, from: json)
    }

    static func recipe() throws -> Recipe {
        let json = """
        {
          "id": "recipe-1",
          "title": "Overnight oats with berries",
          "servings": 2,
          "timeMin": 10,
          "ingredients": [
            {
              "name": "Rolled oats",
              "quantity": 80,
              "unit": "g",
              "grams": 80,
              "category": "pantry",
              "foodId": "FOOD-0012"
            }
          ],
          "steps": [
            "Combine oats and milk in a jar.",
            "Chill overnight and top with berries."
          ],
          "perServing": {
            "energyKJ": 1850,
            "proteinG": 24,
            "carbsG": 68,
            "fatG": 18,
            "fibreG": 9
          },
          "tags": ["breakfast", "high-carb"],
          "origin": "library"
        }
        """
        return try TestFixtures.decode(Recipe.self, from: json)
    }

    static func connections() throws -> ConnectionListResponse {
        let json = """
        {
          "items": [
            {
              "provider": "oura",
              "status": "connected",
              "available": true,
              "connectMethod": "oauth",
              "attribution": null,
              "policyNote": null,
              "connectedAt": "2026-12-01T09:00:00Z",
              "lastSyncedAt": "2026-12-21T05:00:00Z"
            }
          ],
          "nextCursor": null
        }
        """
        return try TestFixtures.decode(ConnectionListResponse.self, from: json)
    }

    /// What the server sends for 100 then 200 load: the numbers the app used to work out itself.
    static func fitness() throws -> FitnessTrendResponse {
        let json = """
        {
          "from": "2026-12-20",
          "to": "2026-12-21",
          "days": [
            {"date": "2026-12-20", "fitness": 2.352, "fatigue": 13.316, "form": -10.964},
            {"date": "2026-12-21", "fitness": 7.000, "fatigue": 30.000, "form": -23.0}
          ]
        }
        """
        return try TestFixtures.decode(FitnessTrendResponse.self, from: json)
    }

    static func insights() throws -> TrainingInsightsResponse {
        let json = """
        {
          "generatedAt": "2026-12-21T07:00:00Z",
          "averageWeeklyLoad": 310,
          "weeks": [
            {
              "weekStart": "2026-12-14",
              "load": 320,
              "plannedLoad": 320
            }
          ]
        }
        """
        return try TestFixtures.decode(TrainingInsightsResponse.self, from: json)
    }

    static func job(
        id: String = "job-1",
        status: String = "succeeded",
        errorMessage: String? = nil
    ) throws -> Job {
        let errorJSON: String
        if let errorMessage {
            errorJSON = "{\"code\": \"internal_error\", \"message\": \"\(errorMessage)\"}"
        } else {
            errorJSON = "null"
        }
        let json = """
        {
          "id": "\(id)",
          "kind": "training_plan_generation",
          "status": "\(status)",
          "createdAt": "2026-12-21T07:00:00Z",
          "startedAt": null,
          "finishedAt": null,
          "error": \(errorJSON),
          "result": null
        }
        """
        return try TestFixtures.decode(Job.self, from: json)
    }
}
