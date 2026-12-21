import Foundation

extension APIClient {
    /// Uploads an ingest batch with an idempotency key so retries are safe.
    public func ingestHealthBatch(
        _ body: IngestBatchBody,
        idempotencyKey: String
    ) async -> APIResult<IngestBatchResponse> {
        await perform(
            .post,
            path: HealthSyncEngine.ingestPath,
            bodyData: encodeBody(body),
            extraHeaders: ["Idempotency-Key": idempotencyKey]
        )
    }
}
