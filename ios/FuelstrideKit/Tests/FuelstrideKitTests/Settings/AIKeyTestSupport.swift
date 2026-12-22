import Foundation
import Testing
@testable import FuelstrideKit

actor StubAiKeyService: AiKeyServicing {
    var getResult: APIResult<AiSettingsResponse>
    var updateResult: APIResult<AiSettingsResponse>
    var deleteResult: APIResult<EmptyResponse>
    var getResults: [APIResult<AiSettingsResponse>]
    var updateDelayNanoseconds: UInt64

    private(set) var getCalls = 0
    private(set) var updateBodies: [UpdateAiSettingsBody] = []
    private(set) var deleteCalls = 0

    init(
        getResult: APIResult<AiSettingsResponse> = .failure(APIError(
            code: .internalError,
            message: "Stub get"
        )),
        updateResult: APIResult<AiSettingsResponse> = .failure(APIError(
            code: .internalError,
            message: "Stub update"
        )),
        deleteResult: APIResult<EmptyResponse> = .success(EmptyResponse()),
        getResults: [APIResult<AiSettingsResponse>] = [],
        updateDelayNanoseconds: UInt64 = 0
    ) {
        self.getResult = getResult
        self.updateResult = updateResult
        self.deleteResult = deleteResult
        self.getResults = getResults
        self.updateDelayNanoseconds = updateDelayNanoseconds
    }

    func getAiSettings() async -> APIResult<AiSettingsResponse> {
        getCalls += 1
        if !getResults.isEmpty {
            return getResults.removeFirst()
        }
        return getResult
    }

    func updateAiSettings(_ body: UpdateAiSettingsBody) async -> APIResult<AiSettingsResponse> {
        updateBodies.append(body)
        if updateDelayNanoseconds > 0 {
            try? await Task.sleep(nanoseconds: updateDelayNanoseconds)
        }
        return updateResult
    }

    func deleteAiSettings() async -> APIResult<EmptyResponse> {
        deleteCalls += 1
        return deleteResult
    }

    func setGetResults(_ results: [APIResult<AiSettingsResponse>]) {
        getResults = results
    }

    func setUpdateResult(_ result: APIResult<AiSettingsResponse>) {
        updateResult = result
    }

    func clearUpdateBodies() {
        updateBodies.removeAll()
    }
}

func aiSettings(
    provider: AiProvider? = .gemini,
    keySet: Bool = true,
    keyHint: String? = "WXYZ",
    source: AiKeySource = .personal,
    updatedAt: String? = "2026-12-21T00:00:00Z"
) -> AiSettingsResponse {
    AiSettingsResponse(
        provider: provider,
        keySet: keySet,
        keyHint: keyHint,
        source: source,
        updatedAt: updatedAt
    )
}

func allStrings(in value: Any, depth: Int = 0) -> [String] {
    guard depth < 6 else { return [] }
    if let string = value as? String {
        return [string]
    }
    if let array = value as? [Any] {
        return array.flatMap { allStrings(in: $0, depth: depth + 1) }
    }
    let mirror = Mirror(reflecting: value)
    if mirror.displayStyle == .optional {
        guard let child = mirror.children.first else { return [] }
        return allStrings(in: child.value, depth: depth + 1)
    }
    guard mirror.displayStyle == .class || mirror.displayStyle == .struct || mirror.displayStyle == .enum
    else { return [] }
    return mirror.children.flatMap { child -> [String] in
        if let text = child.value as? String {
            return [text]
        }
        return allStrings(in: child.value, depth: depth + 1)
    }
}
