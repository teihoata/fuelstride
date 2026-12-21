import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

struct FixtureIndex: Decodable, Sendable {
    struct Entry: Decodable, Sendable {
        let file: String
        let route: String
        let method: String
        let path: String
        let kind: String
        let schema: String
    }

    let openapi: String
    let fixtures: [Entry]
}

enum FixtureError: Error {
    case missing(String)
}

enum FixtureLoader {
    static func url(named file: String) throws -> URL {
        let nsName = file as NSString
        let base = nsName.deletingPathExtension
        let ext = nsName.pathExtension
        if let url = Bundle.module.url(forResource: base, withExtension: ext, subdirectory: "Fixtures") {
            return url
        }
        if let url = Bundle.module.url(forResource: base, withExtension: ext) {
            return url
        }
        throw FixtureError.missing(file)
    }

    static func data(named file: String) throws -> Data {
        try Data(contentsOf: try url(named: file))
    }

    static func index() throws -> FixtureIndex {
        try JSONDecoder().decode(FixtureIndex.self, from: data(named: "index.json"))
    }
}

func makeHTTPResponse(url: URL, status: Int) throws -> HTTPURLResponse {
    guard let response = HTTPURLResponse(
        url: url,
        statusCode: status,
        httpVersion: "HTTP/1.1",
        headerFields: nil
    ) else {
        throw URLError(.badServerResponse)
    }
    return response
}

final class StubTransport: HTTPTransport, @unchecked Sendable {
    typealias UnaryHandler = @Sendable (URLRequest) async throws -> (Data, HTTPURLResponse)
    typealias StreamHandler = @Sendable (URLRequest) async throws -> (
        AsyncThrowingStream<String, Error>,
        HTTPURLResponse
    )

    private let lock = NSLock()
    private var recorded: [URLRequest] = []
    private let unaryHandler: UnaryHandler
    private let streamHandler: StreamHandler

    init(
        unary: @escaping UnaryHandler,
        stream: @escaping StreamHandler = { request in
            let lines = AsyncThrowingStream<String, Error> { continuation in
                continuation.finish()
            }
            return (lines, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
    ) {
        unaryHandler = unary
        streamHandler = stream
    }

    convenience init(
        status: Int = 200,
        json: String = "{}"
    ) {
        let data = Data(json.utf8)
        self.init { request in
            let url = try requireURL(request)
            return (data, try makeHTTPResponse(url: url, status: status))
        }
    }

    var requests: [URLRequest] {
        lock.lock()
        defer { lock.unlock() }
        return recorded
    }

    func data(for request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        record(request)
        return try await unaryHandler(request)
    }

    func stream(for request: URLRequest) async throws -> (AsyncThrowingStream<String, Error>, HTTPURLResponse) {
        record(request)
        return try await streamHandler(request)
    }

    private func record(_ request: URLRequest) {
        lock.lock()
        recorded.append(request)
        lock.unlock()
    }
}

final class LockedCounter: @unchecked Sendable {
    private let lock = NSLock()
    private var count = 0

    func increment() -> Int {
        lock.lock()
        defer { lock.unlock() }
        count += 1
        return count
    }

    var value: Int {
        lock.lock()
        defer { lock.unlock() }
        return count
    }
}

func makeTestClient(
    _ transport: StubTransport,
    tokens: AuthTokens = AuthTokens(accessToken: "access-1", refreshToken: "refresh-1")
) -> APIClient {
    APIClient(baseURL: testBaseURL(), transport: transport, tokenStore: InMemoryTokenStore(tokens: tokens))
}

func collectStates<Value: Sendable>(_ stream: AsyncStream<Loadable<Value>>) async -> [Loadable<Value>] {
    var values: [Loadable<Value>] = []
    for await value in stream {
        values.append(value)
    }
    return values
}

func hasContent<Value: Sendable>(_ states: [Loadable<Value>]) -> Bool {
    states.contains { state in
        if case .content = state { return true }
        return false
    }
}

func testBaseURL() -> URL {
    guard let url = URL(string: "http://localhost:8787") else {
        preconditionFailure("Test base URL is invalid")
    }
    return url
}

func requireURL(_ request: URLRequest) throws -> URL {
    guard let url = request.url else {
        throw URLError(.badURL)
    }
    return url
}

func requireBody(_ request: URLRequest) throws -> Data {
    guard let body = request.httpBody else {
        throw URLError(.badServerResponse)
    }
    return body
}

func decodeJSON<T: Decodable>(_ type: T.Type, _ data: Data) throws -> T {
    try StrictJSONDecoder().decode(type, from: data)
}
