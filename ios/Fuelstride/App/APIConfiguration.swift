import Foundation

/// Reads the API host from the Info.plist value filled in from the xcconfig files.
enum APIConfiguration {
    /// Parses an absolute URL, or stops with a clear message on a misconfigured build.
    static func baseURL(from rawValue: String?) -> URL {
        guard let rawValue,
              let url = URL(string: rawValue),
              url.scheme != nil,
              url.host() != nil
        else {
            preconditionFailure("APIBaseURL is missing or invalid. Check API_BASE_URL in ios/Config.")
        }
        return url
    }

    static func baseURL(in bundle: Bundle = .main) -> URL {
        baseURL(from: bundle.object(forInfoDictionaryKey: "APIBaseURL") as? String)
    }
}
