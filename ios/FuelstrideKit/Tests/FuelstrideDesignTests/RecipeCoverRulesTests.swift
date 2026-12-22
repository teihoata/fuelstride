import Testing
@testable import FuelstrideDesign

@Suite struct RecipeCoverRulesTests {
    private let porridge = [
        RecipeCoverIngredient(aisle: .pantry, grams: 80),
        RecipeCoverIngredient(aisle: .dairyEggs, grams: 250),
        RecipeCoverIngredient(aisle: .produce, grams: 120)
    ]
    private let bowl = [
        RecipeCoverIngredient(aisle: .produce, grams: 400),
        RecipeCoverIngredient(aisle: .meatSeafood, grams: 300),
        RecipeCoverIngredient(aisle: .pantry, grams: 150),
        RecipeCoverIngredient(aisle: .produce, grams: 100)
    ]
    private let oats = [
        RecipeCoverIngredient(aisle: .pantry, grams: 120),
        RecipeCoverIngredient(aisle: .dairyEggs, grams: 200),
        RecipeCoverIngredient(aisle: .frozen, grams: 100),
        RecipeCoverIngredient(aisle: .pantry, grams: 30)
    ]
    private let stirFry = [
        RecipeCoverIngredient(aisle: .chilled, grams: 250),
        RecipeCoverIngredient(aisle: .produce, grams: 200),
        RecipeCoverIngredient(aisle: .pantry, grams: 60)
    ]
    private let toast = [
        RecipeCoverIngredient(aisle: .bakery, grams: 90)
    ]

    @Test func hashesWithStableFnv1a() {
        #expect(RecipeCoverRules.stableHash("porridge-with-berries") == 723_209_053)
        #expect(RecipeCoverRules.stableHash("chicken-kumara-bowl") == 1_112_689_863)
        #expect(RecipeCoverRules.stableHash("overnight-oats") == 3_761_535_695)
    }

    private struct CoverCase {
        let id: String
        let ingredients: [RecipeCoverIngredient]
        let layout: RecipeCoverLayout
        let aisles: [DesignAisle]
    }

    @Test func fiveRecipesAlwaysProduceTheSameArt() {
        let cases = [
            CoverCase(
                id: "porridge-with-berries",
                ingredients: porridge,
                layout: .circles,
                aisles: [.dairyEggs, .produce, .pantry]
            ),
            CoverCase(
                id: "chicken-kumara-bowl",
                ingredients: bowl,
                layout: .arcs,
                aisles: [.produce, .meatSeafood, .pantry]
            ),
            CoverCase(
                id: "overnight-oats",
                ingredients: oats,
                layout: .bands,
                aisles: [.dairyEggs, .pantry, .frozen]
            ),
            CoverCase(
                id: "tofu-stir-fry",
                ingredients: stirFry,
                layout: .arcs,
                aisles: [.chilled, .produce, .pantry]
            ),
            CoverCase(
                id: "toast",
                ingredients: toast,
                layout: .circles,
                aisles: [.bakery, .produce, .meatSeafood]
            )
        ]
        for item in cases {
            let art = RecipeCoverRules.art(recipeID: item.id, ingredients: item.ingredients)
            #expect(art.layout == item.layout, "\(item.id) layout")
            #expect(art.aisles == item.aisles, "\(item.id) colours")
            #expect(art.argb(isDark: false) == item.aisles.map { $0.argb(isDark: false) })
            #expect(art.argb(isDark: true) == item.aisles.map { $0.argb(isDark: true) })
        }
    }

    @Test func picksTheThreeHeaviestDistinctAisles() {
        let ingredients = [
            RecipeCoverIngredient(aisle: .pantry, grams: 50),
            RecipeCoverIngredient(aisle: .produce, grams: 50),
            RecipeCoverIngredient(aisle: .bakery, grams: 10)
        ]
        #expect(RecipeCoverRules.aisles(ingredients: ingredients) == [.pantry, .produce, .bakery])
        #expect(RecipeCoverRules.aisles(ingredients: []) == [.produce, .bakery, .meatSeafood])
    }

    @Test func everyAisleHasALabelAndBothTones() {
        #expect(DesignAisle.allCases.count == 11)
        for aisle in DesignAisle.allCases {
            #expect(!aisle.label.isEmpty)
            #expect((aisle.argb(isDark: false) >> 24) & 0xFF == 0xFF)
            #expect((aisle.argb(isDark: true) >> 24) & 0xFF == 0xFF)
        }
    }
}
