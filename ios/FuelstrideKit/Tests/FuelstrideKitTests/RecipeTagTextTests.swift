import Testing
@testable import FuelstrideKit

struct RecipeTagTextTests {
    @Test func allergensAndSeasonsReadAsWords() {
        #expect(RecipeTagText.text("contains:tree_nuts") == "contains tree nuts")
        #expect(RecipeTagText.text("contains:milk") == "contains milk")
        #expect(RecipeTagText.text("seasonal-autumn") == "autumn season")
        #expect(RecipeTagText.text("high-protein") == "high-protein")
    }
}
