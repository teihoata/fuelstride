import Testing
@testable import FuelstrideKit

@Suite struct APIPathTests {
    @Test func prefixesRoutesWithTheAPIVersion() {
        #expect(APIPath.path("workouts") == "/v1/workouts")
    }

    @Test func normalisesLeadingAndTrailingSlashes() {
        #expect(APIPath.path("/workouts/") == "/v1/workouts")
    }

    @Test func keepsTheVersionWhenTheRouteIsEmpty() {
        #expect(APIPath.path("") == "/v1")
        #expect(APIPath.path("/") == "/v1")
    }
}
