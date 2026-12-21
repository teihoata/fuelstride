import Testing
@testable import FuelstrideDesign

@Suite struct SymbolsTests {
    @Test func everySymbolHasANonEmptyUniqueSystemName() {
        let names = FuelstrideSymbol.allCases.map(\.systemName)
        #expect(names.allSatisfy { !$0.isEmpty })
        #expect(Set(names).count == names.count)
        #expect(FuelstrideSymbol.allCases.count >= 40)
    }

    @Test func everySymbolHasADefaultLabel() {
        let labels = FuelstrideSymbol.allCases.map(\.defaultLabel)
        #expect(labels.allSatisfy { !$0.isEmpty && $0.first?.isUppercase == true })
        #expect(FuelstrideSymbol.today.defaultLabel == "Today")
        #expect(FuelstrideSymbol.proposal.defaultLabel == "Proposal")
    }

    @Test func tabsUseTheirOwnSymbols() {
        let tabs: [FuelstrideSymbol] = [.today, .train, .fuel, .shop, .coach]
        #expect(tabs.map(\.systemName) == [
            "sun.max",
            "figure.run",
            "fork.knife",
            "cart",
            "bubble.left.and.bubble.right",
        ])
        #expect(tabs.map(\.defaultLabel) == ["Today", "Train", "Fuel", "Shop", "Coach"])
    }
}
