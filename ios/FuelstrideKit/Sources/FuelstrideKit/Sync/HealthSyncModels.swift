import Foundation

/// Retry and exponential backoff for transient ingest failures.
public struct RetryPolicy: Equatable, Sendable {
    public let maxAttempts: Int
    public let baseDelayS: Double
    public let multiplier: Double
    public let maxDelayS: Double

    public init(
        maxAttempts: Int = 3,
        baseDelayS: Double = 1,
        multiplier: Double = 2,
        maxDelayS: Double = 60
    ) {
        self.maxAttempts = max(1, maxAttempts)
        self.baseDelayS = max(0, baseDelayS)
        self.multiplier = max(1, multiplier)
        self.maxDelayS = max(0, maxDelayS)
    }

    /// The delay before the next attempt after a failed attempt.
    public func delayS(afterAttempt attempt: Int) -> Double {
        guard attempt >= 1 else { return 0 }
        let delay = baseDelayS * pow(multiplier, Double(attempt - 1))
        guard delay.isFinite else { return maxDelayS }
        return min(delay, maxDelayS)
    }
}

/// The outcome of one health sync run.
public struct HealthSyncResult: Equatable, Sendable {
    public let fetched: Int
    public let enqueued: Int
    public let uploaded: Int
    public let remaining: Int
    public let skipped: Int
    public let retries: Int
    public let stoppedOffline: Bool
    public let error: APIError?
    public let sourceError: HealthSourceError?

    public init(
        fetched: Int = 0,
        enqueued: Int = 0,
        uploaded: Int = 0,
        remaining: Int = 0,
        skipped: Int = 0,
        retries: Int = 0,
        stoppedOffline: Bool = false,
        error: APIError? = nil,
        sourceError: HealthSourceError? = nil
    ) {
        self.fetched = fetched
        self.enqueued = enqueued
        self.uploaded = uploaded
        self.remaining = remaining
        self.skipped = skipped
        self.retries = retries
        self.stoppedOffline = stoppedOffline
        self.error = error
        self.sourceError = sourceError
    }
}
