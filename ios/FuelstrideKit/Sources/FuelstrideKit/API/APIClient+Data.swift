import Foundation

extension APIClient {
    public func ingestBatch(
        _ body: IngestBatchBody,
        idempotencyKey: String? = nil
    ) async -> APIResult<IngestBatchResponse> {
        var headers: [String: String] = [:]
        if let idempotencyKey {
            headers["Idempotency-Key"] = idempotencyKey
        }
        return await perform(
            .post,
            path: "/v1/ingest/batch",
            bodyData: encodeBody(body),
            extraHeaders: headers
        )
    }

    public func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse> {
        await perform(.post, path: "/v1/imports/file", bodyData: encodeBody(body))
    }

    public func listWorkouts(
        query: WorkoutListQuery = WorkoutListQuery()
    ) async -> APIResult<WorkoutListResponse> {
        await perform(.get, path: "/v1/workouts", queryItems: queryItems(query))
    }

    public func getWorkout(id: String) async -> APIResult<Workout> {
        await perform(.get, path: "/v1/workouts/\(id)")
    }

    public func getDaily(from: String, to: String) async -> APIResult<DailyResponse> {
        await perform(.get, path: "/v1/daily", queryItems: queryItems(DailyQuery(from: from, to: to)))
    }

    public func getFitnessTrend(from: String, to: String) async -> APIResult<FitnessTrendResponse> {
        await perform(.get, path: "/v1/insights/fitness", queryItems: queryItems(DailyQuery(from: from, to: to)))
    }

    public func getTrainingInsights() async -> APIResult<TrainingInsightsResponse> {
        await perform(.get, path: "/v1/insights/training")
    }

    /// The newest finished week, or the one starting on the Monday `weekStart`.
    public func getWeeklyReview(weekStart: String? = nil) async -> APIResult<WeeklyReview> {
        await perform(
            .get,
            path: "/v1/insights/weekly-review",
            queryItems: queryItems(WeeklyReviewQuery(weekStart: weekStart))
        )
    }
}
