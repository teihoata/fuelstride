import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum HTTPMethod: String, Sendable {
    case get = "GET"
    case post = "POST"
    case patch = "PATCH"
    case put = "PUT"
    case delete = "DELETE"
}

/// The network boundary the API client talks to. Tests inject a stub.
public protocol HTTPTransport: Sendable {
    func data(for request: URLRequest) async throws -> (Data, HTTPURLResponse)
    func stream(for request: URLRequest) async throws -> (AsyncThrowingStream<String, Error>, HTTPURLResponse)
}

/// The live transport, backed by `URLSession`.
public final class URLSessionTransport: HTTPTransport, Sendable {
    private let session: URLSession

    public init(session: URLSession = .shared) {
        self.session = session
    }

    public func data(for request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw URLError(.badServerResponse)
        }
        return (data, http)
    }

    public func stream(
        for request: URLRequest
    ) async throws -> (AsyncThrowingStream<String, Error>, HTTPURLResponse) {
        let delegate = URLSessionStreamDelegate()
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 300
        let streamSession = URLSession(
            configuration: configuration,
            delegate: delegate,
            delegateQueue: nil
        )
        let task = streamSession.dataTask(with: request)
        delegate.start(task: task, session: streamSession)
        let response = try await delegate.waitForResponse()
        return (delegate.lines, response)
    }
}

/// Thrown by streaming calls when the phone has no usable connection.
public struct OfflineError: Error, Equatable, Sendable {
    public init() {}
}

private final class URLSessionStreamDelegate: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    let lines: AsyncThrowingStream<String, Error>
    private let lineContinuation: AsyncThrowingStream<String, Error>.Continuation
    private let lock = NSLock()
    private var response: HTTPURLResponse?
    private var responseContinuation: CheckedContinuation<HTTPURLResponse, Error>?
    private var failure: Error?
    private var buffer = Data()
    private var task: URLSessionDataTask?
    private var session: URLSession?
    private var finished = false

    override init() {
        let (stream, continuation) = AsyncThrowingStream<String, Error>.makeStream()
        lines = stream
        lineContinuation = continuation
        super.init()
        lineContinuation.onTermination = { [weak self] _ in
            self?.cancel()
        }
    }

    func start(task: URLSessionDataTask, session: URLSession) {
        lock.lock()
        self.task = task
        self.session = session
        lock.unlock()
        task.resume()
    }

    func waitForResponse() async throws -> HTTPURLResponse {
        try await withCheckedThrowingContinuation { continuation in
            lock.lock()
            if let response {
                lock.unlock()
                continuation.resume(returning: response)
            } else if let failure {
                lock.unlock()
                continuation.resume(throwing: failure)
            } else {
                responseContinuation = continuation
                lock.unlock()
            }
        }
    }

    func urlSession(
        _ session: URLSession,
        dataTask: URLSessionDataTask,
        didReceive response: URLResponse,
        completionHandler: @escaping (URLSession.ResponseDisposition) -> Void
    ) {
        guard let http = response as? HTTPURLResponse else {
            let error = URLError(.badServerResponse)
            finish(with: error)
            completionHandler(.cancel)
            return
        }
        lock.lock()
        self.response = http
        let continuation = responseContinuation
        responseContinuation = nil
        lock.unlock()
        continuation?.resume(returning: http)
        completionHandler(.allow)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        lock.lock()
        buffer.append(data)
        var emitted: [String] = []
        while let newline = buffer.firstIndex(of: 0x0A) {
            var line = buffer.subdata(in: buffer.startIndex..<newline)
            buffer.removeSubrange(buffer.startIndex...newline)
            if line.last == 0x0D {
                line.removeLast()
            }
            emitted.append(String(bytes: line, encoding: .utf8) ?? "")
        }
        lock.unlock()
        for line in emitted {
            lineContinuation.yield(line)
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        if let error {
            finish(with: error)
        } else {
            finish(with: nil)
        }
    }

    private func finish(with error: Error?) {
        lock.lock()
        if finished {
            lock.unlock()
            return
        }
        finished = true
        var remaining: String?
        if error == nil, !buffer.isEmpty {
            remaining = String(bytes: buffer, encoding: .utf8) ?? ""
            buffer.removeAll()
        }
        failure = error
        let continuation = responseContinuation
        responseContinuation = nil
        let currentSession = session
        task = nil
        session = nil
        lock.unlock()
        if let remaining {
            lineContinuation.yield(remaining)
        }
        if let error {
            if let continuation {
                continuation.resume(throwing: error)
            }
            lineContinuation.finish(throwing: error)
        } else {
            if let continuation {
                continuation.resume(throwing: URLError(.badServerResponse))
            }
            lineContinuation.finish()
        }
        currentSession?.finishTasksAndInvalidate()
    }

    private func cancel() {
        lock.lock()
        let currentTask = task
        let currentSession = session
        task = nil
        session = nil
        let wasFinished = finished
        finished = true
        lock.unlock()
        if !wasFinished {
            currentTask?.cancel()
            currentSession?.invalidateAndCancel()
        }
    }
}
