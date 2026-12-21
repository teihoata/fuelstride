import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

extension APIClient {
    public func listCoachThreads(
        query: PaginationQuery = PaginationQuery()
    ) async -> APIResult<CoachThreadListResponse> {
        await perform(.get, path: "/v1/coach/threads", queryItems: queryItems(query))
    }

    public func createCoachThread(_ body: CoachThreadCreateBody) async -> APIResult<CoachThread> {
        await perform(.post, path: "/v1/coach/threads", bodyData: encodeBody(body))
    }

    public func getCoachThread(id: String) async -> APIResult<CoachThreadDetail> {
        await perform(.get, path: "/v1/coach/threads/\(id)")
    }

    public func listProposals(
        query: ProposalListQuery = ProposalListQuery()
    ) async -> APIResult<ProposalListResponse> {
        await perform(.get, path: "/v1/proposals", queryItems: queryItems(query))
    }

    public func acceptProposal(id: String) async -> APIResult<Proposal> {
        await perform(.post, path: "/v1/proposals/\(id)/accept")
    }

    public func rejectProposal(
        id: String,
        body: RejectProposalBody = RejectProposalBody()
    ) async -> APIResult<Proposal> {
        await perform(.post, path: "/v1/proposals/\(id)/reject", bodyData: encodeBody(body))
    }

    /// Streams the coach's reply as Server-Sent Events.
    public func streamCoachMessage(
        threadId: String,
        content: String
    ) -> AsyncThrowingStream<CoachStreamEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    try await self.runCoachStream(
                        threadId: threadId,
                        content: content,
                        continuation: continuation
                    )
                    continuation.finish()
                } catch let error as URLError where APIError.isOffline(error) {
                    continuation.finish(throwing: OfflineError())
                } catch let error as APIError {
                    continuation.finish(throwing: error)
                } catch is CancellationError {
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: APIError(
                        code: .upstreamError,
                        message: "The coach stream failed"
                    ))
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    private func runCoachStream(
        threadId: String,
        content: String,
        continuation: AsyncThrowingStream<CoachStreamEvent, Error>.Continuation
    ) async throws {
        let (lines, response) = try await openAuthorizedCoachStream(threadId: threadId, content: content)
        guard (200..<300).contains(response.statusCode) else {
            throw try await coachError(status: response.statusCode, lines: lines)
        }
        try await forwardCoachEvents(lines: lines, continuation: continuation)
    }

    private func openAuthorizedCoachStream(
        threadId: String,
        content: String
    ) async throws -> (AsyncThrowingStream<String, Error>, HTTPURLResponse) {
        guard let tokens = await authCoordinator.loadTokens() else {
            throw APIError(code: .unauthorized, message: "Not signed in")
        }
        let first = try await openCoachStream(
            threadId: threadId,
            content: content,
            accessToken: tokens.accessToken
        )
        guard first.1.statusCode == 401 else {
            return first
        }
        let refreshed = try await authCoordinator.refresh(failedAccessToken: tokens.accessToken)
        return try await openCoachStream(
            threadId: threadId,
            content: content,
            accessToken: refreshed.accessToken
        )
    }

    private func coachError(
        status: Int,
        lines: AsyncThrowingStream<String, Error>
    ) async throws -> APIError {
        var body = Data()
        for try await line in lines {
            body.append(contentsOf: line.utf8)
            body.append(0x0A)
        }
        if let errorBody = try? decoder.decode(APIErrorBody.self, from: body) {
            return APIError(detail: errorBody.error, statusCode: status)
        }
        return APIError(
            code: APIError.code(forStatus: status),
            message: "The coach request failed",
            statusCode: status
        )
    }

    private func forwardCoachEvents(
        lines: AsyncThrowingStream<String, Error>,
        continuation: AsyncThrowingStream<CoachStreamEvent, Error>.Continuation
    ) async throws {
        var dataLines: [String] = []
        for try await line in lines {
            if line.isEmpty {
                if let event = try decodeCoachEvent(dataLines) {
                    continuation.yield(event)
                    dataLines.removeAll()
                    if case .done = event { return }
                    continue
                }
                dataLines.removeAll()
            } else if line.hasPrefix("data:") {
                var value = String(line.dropFirst(5))
                if value.hasPrefix(" ") {
                    value.removeFirst()
                }
                dataLines.append(value)
            }
        }
        if let event = try decodeCoachEvent(dataLines) {
            continuation.yield(event)
        }
    }

    private func openCoachStream(
        threadId: String,
        content: String,
        accessToken: String
    ) async throws -> (AsyncThrowingStream<String, Error>, HTTPURLResponse) {
        guard let url = makeURL(path: "/v1/coach/threads/\(threadId)/messages", queryItems: []),
              let bodyData = encodeBody(SendCoachMessageBody(content: content))
        else {
            throw APIError(code: .internalError, message: "Could not build the coach request")
        }
        var request = URLRequest(url: url)
        request.httpMethod = HTTPMethod.post.rawValue
        request.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.httpBody = bodyData
        return try await transport.stream(for: request)
    }

    private func decodeCoachEvent(_ lines: [String]) throws -> CoachStreamEvent? {
        guard !lines.isEmpty else { return nil }
        let data = Data(lines.joined(separator: "\n").utf8)
        do {
            return try decoder.decode(CoachStreamEvent.self, from: data)
        } catch {
            throw APIError(code: .upstreamError, message: "The coach stream sent an unreadable event")
        }
    }
}
