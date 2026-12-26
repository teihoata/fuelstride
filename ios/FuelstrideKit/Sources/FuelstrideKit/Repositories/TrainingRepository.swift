import Foundation

/// Cached-first, then fresh access to goals, workouts, daily summaries,
/// training insights and plans.
public struct TrainingRepository: Sendable {
    let api: APIClient
    let cache: any CacheStore
    let outbox: any OutboxStore
    let loader: RepositoryLoader

    public init(
        api: APIClient,
        cache: any CacheStore,
        outbox: any OutboxStore,
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.api = api
        self.cache = cache
        self.outbox = outbox
        self.loader = RepositoryLoader(cache: cache, now: now, hasConnection: api.hasConnection)
    }

    public func goals(query: GoalListQuery = GoalListQuery()) -> AsyncStream<Loadable<GoalListResponse>> {
        loader.stream(
            key: cacheKey("training.goals", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listGoals(query: query)
            }
        )
    }

    /// The goal in use, saved copy first.
    public func currentGoal() -> AsyncStream<Loadable<GoalCurrentResponse>> {
        loader.stream(key: "training.goal.current") { [api] in
            await api.currentGoal()
        }
    }

    /// Keeps the changed goal and forgets what was worked out from the old one.
    public func goalChanged(to goal: Goal) async {
        if let data = try? JSONEncoder().encode(GoalCurrentResponse(goal: goal)) {
            try? await cache.set(CachedEntry(data: data, fetchedAt: Date()), forKey: "training.goal.current")
        }
        let entries = (try? await cache.allEntries()) ?? [:]
        for key in entries.keys where key.hasPrefix("nutrition.targets") || key.hasPrefix("training.goals") {
            try? await cache.remove(forKey: key)
        }
    }

    public func workouts(
        query: WorkoutListQuery = WorkoutListQuery()
    ) -> AsyncStream<Loadable<WorkoutListResponse>> {
        loader.stream(
            key: cacheKey("training.workouts", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listWorkouts(query: query)
            }
        )
    }

    public func workout(id: String) -> AsyncStream<Loadable<Workout>> {
        loader.stream(key: "training.workout.\(id)") { [api] in
            await api.getWorkout(id: id)
        }
    }

    public func daily(from: String, to: String) -> AsyncStream<Loadable<DailyResponse>> {
        let query = DailyQuery(from: from, to: to)
        return loader.stream(
            key: cacheKey("training.daily", query: query),
            isEmpty: { $0.days.isEmpty },
            fetch: { [api] in
                await api.getDaily(from: from, to: to)
            }
        )
    }

    public func fitnessTrend(from: String, to: String) -> AsyncStream<Loadable<FitnessTrendResponse>> {
        loader.stream(
            key: cacheKey("training.fitness", query: DailyQuery(from: from, to: to)),
            isEmpty: { $0.days.isEmpty },
            fetch: { [api] in
                await api.getFitnessTrend(from: from, to: to)
            }
        )
    }

    public func insights() -> AsyncStream<Loadable<TrainingInsightsResponse>> {
        loader.stream(
            key: "training.insights",
            isEmpty: { $0.weeks.isEmpty },
            fetch: { [api] in
                await api.getTrainingInsights()
            }
        )
    }

    /// The newest finished week, or the one starting `weekStart`; `not_found` before the first ends.
    public func weeklyReview(weekStart: String? = nil) -> AsyncStream<Loadable<WeeklyReview>> {
        loader.stream(key: "training.weeklyReview.\(weekStart ?? "newest")") { [api] in
            await api.getWeeklyReview(weekStart: weekStart)
        }
    }

    public func activePlan() -> AsyncStream<Loadable<TrainingPlan>> {
        loader.stream(key: "training.plan.active") { [api] in
            await api.getActivePlan()
        }
    }

    public func plan(id: String) -> AsyncStream<Loadable<TrainingPlan>> {
        loader.stream(key: "training.plan.\(id)") { [api] in
            await api.getTrainingPlan(id: id)
        }
    }

    public func createGoal(_ body: GoalCreateBody) async -> APIResult<Goal> {
        await api.createGoal(body)
    }

    public func updateGoal(id: String, _ body: GoalUpdateBody) async -> APIResult<Goal> {
        await api.updateGoal(id: id, body)
    }

    public func deleteGoal(id: String) async -> APIResult<EmptyResponse> {
        await api.deleteGoal(id: id)
    }

    public func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse> {
        await api.generateTrainingPlan(goalId: goalId)
    }

    /// Stops the plan on the server, then drops every saved answer that described it, so none of
    /// them can come back while offline. It needs a connection and is never queued.
    public func stopPlan(id: String) async -> APIResult<OkResponse> {
        let result = await api.stopTrainingPlan(id: id)
        guard case .success = result else { return result }
        let saved = (try? await cache.allEntries()) ?? [:]
        let prefixes = ["training.plan.", "nutrition.targets", "coach.proposals"]
        for key in saved.keys where prefixes.contains(where: key.hasPrefix) {
            try? await cache.remove(forKey: key)
        }
        return result
    }

    public func moveOptions(
        planId: String,
        workoutId: String
    ) async -> APIResult<PlannedWorkoutMoveOptionsResponse> {
        await api.getPlannedWorkoutMoveOptions(planId: planId, workoutId: workoutId)
    }

    /// Moves a session on the server, then puts it on its new day in the saved plans and drops the
    /// saved fuel targets. It needs a connection and is never queued: by then the day may not be
    /// allowed.
    public func movePlannedWorkout(
        planId: String,
        workoutId: String,
        date: String
    ) async -> APIResult<PlannedWorkout> {
        let body = UpdatePlannedWorkoutBody(date: date)
        let result = await api.updatePlannedWorkout(planId: planId, workoutId: workoutId, body: body)
        guard case .success(let moved) = result else { return result }
        for key in ["training.plan.active", "training.plan.\(planId)"] {
            guard let entry = try? await cache.entry(forKey: key),
                  let plan = try? StrictJSONDecoder().decode(TrainingPlan.self, from: entry.data),
                  let data = try? JSONEncoder().encode(plan.replacing(moved))
            else { continue }
            try? await cache.set(CachedEntry(data: data, fetchedAt: entry.fetchedAt), forKey: key)
        }
        let saved = (try? await cache.allEntries()) ?? [:]
        let prefixes = ["nutrition.targets", "nutrition.refuel"]
        for key in saved.keys where prefixes.contains(where: key.hasPrefix) {
            try? await cache.remove(forKey: key)
        }
        return result
    }

    public func updatePlannedWorkout(
        planId: String,
        workoutId: String,
        body: UpdatePlannedWorkoutBody
    ) async -> APIResult<PlannedWorkout> {
        let result = await api.updatePlannedWorkout(planId: planId, workoutId: workoutId, body: body)
        if result.isOffline {
            do {
                let bodyData = try JSONEncoder().encode(body)
                let item = OutboxItem(
                    method: HTTPMethod.patch.rawValue,
                    path: "/v1/plans/\(planId)/workouts/\(workoutId)",
                    body: bodyData
                )
                try await outbox.enqueue(item)
            } catch {
                return .failure(APIError(
                    code: .internalError,
                    message: "Could not queue the offline update"
                ))
            }
        }
        return result
    }

    public func ingestBatch(_ body: IngestBatchBody) async -> APIResult<IngestBatchResponse> {
        await api.ingestBatch(body)
    }

    public func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse> {
        await api.importFile(body)
    }

    public func flushOutbox() async -> OutboxFlushResult {
        await OutboxUploader(store: outbox, api: api).flush()
    }
}
