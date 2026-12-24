import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct PlanGenerationUnavailableTests {
    @Test func failedJobKeepsFeatureUnavailableCode() async throws {
        let service = FakeTrainService()
        service.generateResult = .success(try TestFixtures.decode(
            JobAcceptedResponse.self,
            from: "{\"jobId\": \"job-1\"}"
        ))
        let goal = try TestTrainFixtures.currentGoal()
        service.goalStream = TestFixtures.stream([.loading, .content(goal, isStale: false)])
        let failedJob = try decodeJob(
            status: "failed",
            code: "feature_unavailable",
            message: "Training-plan generation is not configured on this server."
        )
        service.jobResponses = [.success(failedJob)]
        let model = PlanGenerationViewModel(service: service, maxPollAttempts: 5) {}
        await model.loadIfNeeded()
        await model.generate()
        guard case .error(.api(let error)) = model.state else {
            Issue.record("Expected error state")
            return
        }
        #expect(error.code == .featureUnavailable)
    }

    private func decodeJob(status: String, code: String, message: String) throws -> Job {
        let json = """
        {
          "id": "job-1",
          "kind": "training_plan",
          "status": "\(status)",
          "createdAt": "2026-12-20T03:00:00Z",
          "error": { "code": "\(code)", "message": "\(message)" }
        }
        """
        return try StrictJSONDecoder().decode(Job.self, from: Data(json.utf8))
    }
}
