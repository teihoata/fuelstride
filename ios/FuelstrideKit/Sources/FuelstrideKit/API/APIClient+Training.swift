import Foundation

extension APIClient {
    public func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse> {
        await perform(
            .post,
            path: "/v1/plans/generate",
            bodyData: encodeBody(GeneratePlanBody(goalId: goalId))
        )
    }

    public func getActivePlan() async -> APIResult<TrainingPlan> {
        await perform(.get, path: "/v1/plans/active")
    }

    public func getTrainingPlan(id: String) async -> APIResult<TrainingPlan> {
        await perform(.get, path: "/v1/plans/\(id)")
    }

    public func stopTrainingPlan(id: String) async -> APIResult<OkResponse> {
        await perform(.post, path: "/v1/plans/\(id)/stop")
    }

    public func getPlannedWorkoutMoveOptions(
        planId: String,
        workoutId: String
    ) async -> APIResult<PlannedWorkoutMoveOptionsResponse> {
        await perform(.get, path: "/v1/plans/\(planId)/workouts/\(workoutId)/move-options")
    }

    public func updatePlannedWorkout(
        planId: String,
        workoutId: String,
        body: UpdatePlannedWorkoutBody
    ) async -> APIResult<PlannedWorkout> {
        await perform(
            .patch,
            path: "/v1/plans/\(planId)/workouts/\(workoutId)",
            bodyData: encodeBody(body)
        )
    }
}
