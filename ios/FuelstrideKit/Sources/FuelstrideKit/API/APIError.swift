import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// The `error` object inside the API error body.
public struct APIErrorDetail: Codable, Equatable, Sendable {
    public let code: APIErrorCode
    public let message: String
    public let details: JSONValue?

    public init(code: APIErrorCode, message: String, details: JSONValue? = nil) {
        self.code = code
        self.message = message
        self.details = details
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case code, message, details
    }
}

/// The single error body shape used by every API route.
public struct APIErrorBody: Codable, Equatable, Sendable {
    public let error: APIErrorDetail

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case error
    }
}

/// A typed API failure: either one of the contract's error codes or a
/// transport failure mapped to one.
public struct APIError: Error, Equatable, Sendable {
    public let code: APIErrorCode
    public let message: String
    public let details: JSONValue?
    public let statusCode: Int?

    public init(
        code: APIErrorCode,
        message: String,
        details: JSONValue? = nil,
        statusCode: Int? = nil
    ) {
        self.code = code
        self.message = message
        self.details = details
        self.statusCode = statusCode
    }

    public init(detail: APIErrorDetail, statusCode: Int? = nil) {
        self.init(
            code: detail.code,
            message: detail.message,
            details: detail.details,
            statusCode: statusCode
        )
    }
}

/// The result of one API call.
public enum APIResult<Value: Sendable>: Sendable {
    case success(Value)
    case failure(APIError)
    case offline

    public var value: Value? {
        if case .success(let value) = self { return value }
        return nil
    }

    public var error: APIError? {
        if case .failure(let error) = self { return error }
        return nil
    }

    public var isOffline: Bool {
        if case .offline = self { return true }
        return false
    }
}

extension APIResult: Equatable where Value: Equatable {}

extension APIError {
    static func isOffline(_ error: URLError) -> Bool {
        switch error.code {
        case .notConnectedToInternet,
             .networkConnectionLost,
             .cannotConnectToHost,
             .cannotFindHost,
             .dnsLookupFailed,
             .dataNotAllowed,
             .internationalRoamingOff:
            return true
        default:
            return false
        }
    }

    static func code(forStatus status: Int) -> APIErrorCode {
        if let known = statusCodes[status] {
            return known
        }
        if (500...599).contains(status) {
            return .internalError
        }
        return .internalError
    }

    private static let statusCodes: [Int: APIErrorCode] = [
        400: .validationError,
        422: .validationError,
        401: .unauthorized,
        403: .forbidden,
        404: .notFound,
        409: .conflict,
        413: .payloadTooLarge,
        415: .unsupportedMediaType,
        429: .rateLimited,
        503: .featureUnavailable
    ]
}
