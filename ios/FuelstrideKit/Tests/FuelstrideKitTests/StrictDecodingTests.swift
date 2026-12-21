import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct StrictDecodingTests {
    private static let looseTopLevelSchemas: Set<String> = ["McpResponse", "OpenApiDocument"]

    @Test func everyObjectFixtureRejectsAnUnknownTopLevelField() throws {
        let index = try FixtureLoader.index()
        for entry in index.fixtures where !Self.looseTopLevelSchemas.contains(entry.schema) {
            guard let type = FixtureRoundTripTests.registry[entry.schema] else { continue }
            let data = try FixtureLoader.data(named: entry.file)
            let mutated = try mutateJSON(data) { value in
                if var object = value as? [String: Any] {
                    object["__unknown_field__"] = true
                    return object
                }
                if var array = value as? [Any], !array.isEmpty,
                   var first = array[0] as? [String: Any] {
                    first["__unknown_field__"] = true
                    array[0] = first
                    return array
                }
                return value
            }
            #expect(throws: (any Error).self, "Fixture \(entry.file) accepted an unknown field") {
                _ = try type.roundTrip(mutated)
            }
        }
    }

    @Test func rejectsUnknownNestedFields() throws {
        let meData = try FixtureLoader.data(named: "get-me.response.json")
        let nestedDietary = try mutateJSON(meData) { value in
            guard var root = value as? [String: Any],
                  var profile = root["profile"] as? [String: Any],
                  var dietary = profile["dietary"] as? [String: Any]
            else { return value }
            dietary["__unknown_field__"] = true
            profile["dietary"] = dietary
            root["profile"] = profile
            return root
        }
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(MeResponse.self, from: nestedDietary)
        }

        let dailyData = try FixtureLoader.data(named: "get-daily.response.json")
        let nestedDriver = try mutateJSON(dailyData) { value in
            guard var root = value as? [String: Any],
                  var days = root["days"] as? [Any],
                  var first = days.first as? [String: Any],
                  var readiness = first["readiness"] as? [String: Any],
                  var drivers = readiness["drivers"] as? [Any],
                  var driver = drivers.first as? [String: Any]
            else { return value }
            driver["__unknown_field__"] = true
            drivers[0] = driver
            readiness["drivers"] = drivers
            first["readiness"] = readiness
            days[0] = first
            root["days"] = days
            return root
        }
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(DailyResponse.self, from: nestedDriver)
        }
    }

    @Test func rejectsMissingRequiredFields() throws {
        let meData = try FixtureLoader.data(named: "get-me.response.json")
        let missingEmail = try mutateJSON(meData) { value in
            guard var root = value as? [String: Any],
                  var user = root["user"] as? [String: Any]
            else { return value }
            user.removeValue(forKey: "email")
            root["user"] = user
            return root
        }
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(MeResponse.self, from: missingEmail)
        }

        let workoutData = try FixtureLoader.data(named: "get-workout.response.json")
        let missingSport = try mutateJSON(workoutData) { value in
            guard var object = value as? [String: Any] else { return value }
            object.removeValue(forKey: "sport")
            return object
        }
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(Workout.self, from: missingSport)
        }

        let connectionData = try FixtureLoader.data(named: "list-connections.response.json")
        let missingAttribution = try mutateJSON(connectionData) { value in
            guard var root = value as? [String: Any],
                  var items = root["items"] as? [Any],
                  var first = items.first as? [String: Any]
            else { return value }
            first.removeValue(forKey: "attribution")
            items[0] = first
            root["items"] = items
            return root
        }
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(ConnectionListResponse.self, from: missingAttribution)
        }

        let pageData = try FixtureLoader.data(named: "list-goals.response.json")
        let missingCursor = try mutateJSON(pageData) { value in
            guard var object = value as? [String: Any] else { return value }
            object.removeValue(forKey: "nextCursor")
            return object
        }
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(GoalListResponse.self, from: missingCursor)
        }
    }

    @Test func rejectsUnknownEnumValues() throws {
        let workoutData = try FixtureLoader.data(named: "get-workout.response.json")
        let badSport = try mutateJSON(workoutData) { value in
            guard var object = value as? [String: Any] else { return value }
            object["sport"] = "kayak_polo"
            return object
        }
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(Workout.self, from: badSport)
        }

        let readinessData = Data(#"{"status":"unknown","score":50,"drivers":[]}"#.utf8)
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(Readiness.self, from: readinessData)
        }

        let eventData = Data(#"{"type":"text_delta","delta":"hi","extra":true}"#.utf8)
        #expect(throws: (any Error).self) {
            _ = try StrictJSONDecoder().decode(CoachStreamEvent.self, from: eventData)
        }
    }

    @Test func decodesReadinessInsufficientData() throws {
        let data = Data(#"{"status":"insufficient_data"}"#.utf8)
        let readiness = try StrictJSONDecoder().decode(Readiness.self, from: data)
        #expect(readiness == .insufficientData)
        let encoded = try JSONEncoder().encode(readiness)
        let value = try JSONDecoder().decode(JSONValue.self, from: encoded)
        #expect(value == .object(["status": .string("insufficient_data")]))
    }

    @Test func looseObjectsPreserveExtraFields() throws {
        let data = Data(#"{"openapi":"3.1.0","info":{"title":"t"},"paths":{},"x-extra":1}"#.utf8)
        let document = try StrictJSONDecoder().decode(OpenApiDocument.self, from: data)
        let encoded = try JSONEncoder().encode(document)
        let value = try JSONDecoder().decode(JSONValue.self, from: encoded)
        guard case .object(let object) = value else {
            Issue.record("Expected an object")
            return
        }
        #expect(object["x-extra"] == .int(1))
    }
}

func mutateJSON(
    _ data: Data,
    _ transform: (Any) throws -> Any
) throws -> Data {
    let parsed = try JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed])
    let transformed = try transform(parsed)
    return try JSONSerialization.data(withJSONObject: transformed, options: [.sortedKeys])
}
