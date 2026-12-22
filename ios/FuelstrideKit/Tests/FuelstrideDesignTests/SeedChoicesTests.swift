import Testing
@testable import FuelstrideDesign

@Suite struct SeedChoicesTests {
    @Test func offersTheDesignLanguagesFiveSeeds() {
        #expect(GeneratedTokens.Seed.choices.map(\.rawValue) == ["brand", "ocean", "violet", "rose", "gold"])
    }

    @Test func everySeedStandsBehindOneOfferedSwatch() {
        #expect(GeneratedTokens.Seed.allCases.allSatisfy { GeneratedTokens.Seed.choices.contains($0.choice) })
        #expect(GeneratedTokens.Seed.ember.choice == .gold)
    }
}
