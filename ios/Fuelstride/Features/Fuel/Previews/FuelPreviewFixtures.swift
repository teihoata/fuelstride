import Foundation

/// Invented JSON fixtures for the Fuel previews.
enum FuelPreviewFixtures {
static let recipe = """
{
  "id": "01936c8e-1c2a-7000-8000-000000000008",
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
    },
    {
      "name": "Milk",
      "quantity": 250,
      "unit": "ml",
      "grams": 250,
      "category": "dairy_eggs",
      "foodId": "FOOD-0003"
    },
    {
      "name": "Berries",
      "quantity": 100,
      "unit": "g",
      "grams": 100,
      "category": "produce",
      "foodId": "FOOD-0041"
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

static let beans = """
{
  "id": "01936c8e-1c2a-7000-8000-000000000018",
  "title": "Beans on toast",
  "servings": 2,
  "timeMin": 12,
  "ingredients": [
    {
      "name": "Wholegrain bread",
      "quantity": 4,
      "unit": "each",
      "grams": 160,
      "category": "bakery",
      "foodId": "FOOD-0020"
    },
    {
      "name": "Baked beans",
      "quantity": 400,
      "unit": "g",
      "grams": 400,
      "category": "pantry",
      "foodId": "FOOD-0021"
    }
  ],
  "steps": [
    "Warm the beans in a saucepan.",
    "Toast the bread and spoon the beans over it."
  ],
  "perServing": {
    "energyKJ": 1500,
    "proteinG": 20,
    "carbsG": 55,
    "fatG": 10,
    "fibreG": 12
  },
  "tags": ["lunch", "quick"],
  "origin": "library"
}
"""

static let targets = """
{
  "from": "2026-12-21",
  "to": "2026-12-27",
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
    },
    {
      "date": "2026-12-22",
      "dayType": "rest",
      "energyKJ": 9500,
      "proteinG": 130,
      "carbsG": 300,
      "fatG": 85,
      "fibreG": 32,
      "fluidMl": 2500
    }
  ]
}
"""

static let plan = """
{
  "id": "01936c8e-1c2a-7000-8000-000000000009",
  "userId": "01936c8e-1c2a-7000-8000-000000000001",
  "weekStart": "2026-12-21",
  "status": "active",
  "days": [
    {
      "date": "2026-12-21",
      "meals": [
        {
          "slot": "breakfast",
          "recipeId": "01936c8e-1c2a-7000-8000-000000000008",
          "servings": 1
        },
        {
          "slot": "lunch",
          "recipeId": "01936c8e-1c2a-7000-8000-000000000018",
          "servings": 2
        }
      ]
    },
    {
      "date": "2026-12-22",
      "meals": [
        {
          "slot": "dinner",
          "recipeId": "01936c8e-1c2a-7000-8000-000000000008",
          "servings": 1
        }
      ]
    }
  ]
}
"""

static let profile = """
{
  "user": {
    "id": "01936c8e-1c2a-7000-8000-000000000001",
    "email": "alex.tane@example.test",
    "createdAt": "2026-12-01T08:00:00Z"
  },
  "profile": {
    "userId": "01936c8e-1c2a-7000-8000-000000000001",
    "displayName": "Alex Tane",
    "birthYear": 1990,
    "sex": "unspecified",
    "heightCm": 175,
    "weightKg": 72.5,
    "timeZone": "Pacific/Auckland",
    "locale": "en-NZ",
    "energyUnit": "kJ",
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

static let groceryList = """
{
  "id": "01936c8e-1c2a-7000-8000-000000000010",
  "userId": "01936c8e-1c2a-7000-8000-000000000001",
  "mealPlanId": "01936c8e-1c2a-7000-8000-000000000009",
  "title": "Week of 21/12/2026",
  "retailer": null,
  "items": []
}
"""
}
