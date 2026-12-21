import Testing
@testable import FuelstrideDesign

@Suite struct SpacingTests {
    @Test func followsTheFourPointGrid() {
        #expect(Spacing.points(0) == 0)
        #expect(Spacing.points(1) == 4)
        #expect(Spacing.points(4) == 16)
    }
}
