import Foundation

extension APIClient {
    public func listGoals(query: GoalListQuery = GoalListQuery()) async -> APIResult<GoalListResponse> {
        await perform(.get, path: "/v1/goals", queryItems: queryItems(query))
    }

    public func currentGoal() async -> APIResult<GoalCurrentResponse> {
        await perform(.get, path: "/v1/goals/current")
    }

    public func createGoal(_ body: GoalCreateBody) async -> APIResult<Goal> {
        await perform(.post, path: "/v1/goals", bodyData: encodeBody(body))
    }

    public func updateGoal(id: String, _ body: GoalUpdateBody) async -> APIResult<Goal> {
        await perform(.patch, path: "/v1/goals/\(id)", bodyData: encodeBody(body))
    }

    public func deleteGoal(id: String) async -> APIResult<EmptyResponse> {
        await perform(.delete, path: "/v1/goals/\(id)")
    }
}
