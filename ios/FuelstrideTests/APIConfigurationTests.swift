import Foundation
import Testing
@testable import Fuelstride

@Suite struct APIConfigurationTests {
    @Test func parsesAnAbsoluteURL() {
        let url = APIConfiguration.baseURL(from: "http://localhost:8787")
        #expect(url.scheme == "http")
        #expect(url.host() == "localhost")
        #expect(url.port == 8787)
    }
}
