import Foundation
import FuelstrideDesign
import FuelstrideKit
import Observation

/// Drives the Privacy and data screen: AI consent, export and deletion.
@MainActor
@Observable
final class SettingsPrivacyViewModel {
    private(set) var state: SettingsScreenState<SettingsPrivacyContent>
    private(set) var sources: [SourceId] = []
    private(set) var withheldSources: [SourceId] = []
    private(set) var selectedSources: Set<SourceId> = []
    private(set) var aiProcessing = false
    private(set) var isSaving = false
    private(set) var saveError: SettingsError?
    private(set) var validationMessage: String?
    private(set) var isExporting = false
    private(set) var exportError: SettingsError?
    private(set) var exportFile: SettingsExportFile?
    private(set) var isShowingDeleteConfirmation = false
    private(set) var isDeleting = false
    private(set) var deleteError: SettingsError?
    private(set) var notice: SettingsNotice?

    @ObservationIgnored private let services: any SettingsService
    @ObservationIgnored private let onSignOut: @MainActor () -> Void
    @ObservationIgnored private let fileDirectory: URL
    @ObservationIgnored private let now: @Sendable () -> Date
    @ObservationIgnored private var hasLoaded: Bool

    init(
        services: any SettingsService,
        onSignOut: @escaping @MainActor () -> Void = {},
        fileDirectory: URL = FileManager.default.temporaryDirectory,
        now: @escaping @Sendable () -> Date = { Date() },
        initialState: SettingsScreenState<SettingsPrivacyContent>? = nil
    ) {
        self.services = services
        self.onSignOut = onSignOut
        self.fileDirectory = fileDirectory
        self.now = now
        self.state = initialState ?? .loading
        self.hasLoaded = initialState != nil
        if case .content(let content, _)? = initialState {
            self.sources = content.availableSources
            self.withheldSources = content.withheldSources
            self.selectedSources = content.selectedSources
            self.aiProcessing = content.aiProcessing
        }
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        saveError = nil
        exportError = nil
        validationMessage = nil
        async let consentTask = services.getConsent()
        async let connectionsTask = services.listConnections(query: PaginationQuery())
        let (consentResult, connectionsResult) = await (consentTask, connectionsTask)
        switch consentResult {
        case .failure(let error):
            state = .error(.api(error.code))
        case .offline:
            state = .error(.offline)
        case .success(let consent):
            let connected: [SourceId]
            if case .success(let page) = connectionsResult {
                connected = page.items
                    .filter { $0.status == .connected }
                    .map(\.provider)
            } else {
                connected = []
            }
            let candidates = Self.candidateSources(consent: consent, connected: connected)
            let withheld = Self.withheldSources(consent: consent, connected: connected)
            let selected = Set(consent.aiSources.filter { candidates.contains($0) })
            sources = candidates
            withheldSources = withheld
            selectedSources = selected
            aiProcessing = consent.aiProcessing
            if candidates.isEmpty {
                state = .empty
            } else {
                let content = SettingsPrivacyContent(
                    aiProcessing: consent.aiProcessing,
                    availableSources: candidates,
                    selectedSources: selected,
                    withheldSources: withheld
                )
                state = .content(content, isStale: false)
            }
        }
    }

    /// The sources that can be chosen for AI: Apple Health, connected cloud providers and existing consent.
    static func candidateSources(consent: Consent, connected: [SourceId]) -> [SourceId] {
        var ordered: [SourceId] = [.appleHealth]
        for provider in CloudProviderCatalog.providers
            where connected.contains(provider) && provider != .strava && !ordered.contains(provider) {
            ordered.append(provider)
        }
        for source in consent.aiSources
            where source != .strava && !ordered.contains(source) {
            ordered.append(source)
        }
        return ordered
    }

    static func withheldSources(consent: Consent, connected: [SourceId]) -> [SourceId] {
        if connected.contains(.strava) || consent.aiSources.contains(.strava) {
            return [.strava]
        }
        return []
    }

    func setAIProcessing(_ isOn: Bool) {
        aiProcessing = isOn
        validationMessage = nil
        saveError = nil
    }

    func setSource(_ source: SourceId, isOn: Bool) {
        guard sources.contains(source) else { return }
        if isOn {
            selectedSources.insert(source)
        } else {
            selectedSources.remove(source)
        }
        validationMessage = nil
        saveError = nil
    }

    func isSelected(_ source: SourceId) -> Bool {
        selectedSources.contains(source)
    }

    /// Saves the AI processing toggle and selected sources.
    @discardableResult
    func saveConsent() async -> Bool {
        guard !isSaving else { return false }
        saveError = nil
        validationMessage = nil
        notice = nil
        let ordered = sources.filter { selectedSources.contains($0) }
        if aiProcessing && ordered.isEmpty {
            validationMessage = "Choose at least one source, or turn AI off."
            return false
        }
        isSaving = true
        defer { isSaving = false }
        let body = UpdateConsentBody(
            aiProcessing: aiProcessing,
            aiSources: aiProcessing ? ordered : []
        )
        switch await services.updateConsent(body) {
        case .success(let consent):
            applySavedConsent(consent)
            notice = SettingsNotice(kind: .success, title: "AI settings saved")
            return true
        case .failure(let error):
            saveError = .api(error.code)
            return false
        case .offline:
            saveError = .offline
            return false
        }
    }

    private func applySavedConsent(_ consent: Consent) {
        aiProcessing = consent.aiProcessing
        let selected = Set(consent.aiSources.filter { sources.contains($0) })
        selectedSources = selected
        if case .content(_, let isStale) = state {
            let content = SettingsPrivacyContent(
                aiProcessing: consent.aiProcessing,
                availableSources: sources,
                selectedSources: selected,
                withheldSources: withheldSources
            )
            state = .content(content, isStale: isStale)
        }
    }

    /// Exports all account data as JSON and prepares it for the share sheet.
    func exportData() async {
        guard !isExporting else { return }
        exportError = nil
        notice = nil
        isExporting = true
        defer { isExporting = false }
        switch await services.exportAccount() {
        case .success(let response):
            do {
                exportFile = try Self.writeExport(
                    response,
                    directory: fileDirectory,
                    name: SettingsFormat.exportFileName(now: now())
                )
                notice = SettingsNotice(
                    kind: .success,
                    title: "Export ready",
                    message: "Choose where to save or share your data."
                )
            } catch {
                exportError = .message("Couldn't save the export file. Try again.")
            }
        case .failure(let error):
            exportError = .api(error.code)
        case .offline:
            exportError = .offline
        }
    }

    static func writeExport(
        _ response: AccountExportResponse,
        directory: URL,
        name: String
    ) throws -> SettingsExportFile {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let data = try encoder.encode(response)
        let url = directory.appendingPathComponent(name)
        try data.write(to: url, options: .atomic)
        return SettingsExportFile(name: name, url: url)
    }

    func dismissExport() {
        exportFile = nil
    }

    func requestDeleteData() {
        guard !isDeleting else { return }
        deleteError = nil
        isShowingDeleteConfirmation = true
    }

    func cancelDeleteData() {
        isShowingDeleteConfirmation = false
    }

    /// Permanently deletes the account and all its data after confirmation.
    @discardableResult
    func confirmDeleteData() async -> Bool {
        guard !isDeleting else { return false }
        isShowingDeleteConfirmation = false
        isDeleting = true
        deleteError = nil
        defer { isDeleting = false }
        switch await services.deleteAccount() {
        case .success:
            await services.clearSession()
            onSignOut()
            return true
        case .failure(let error):
            deleteError = .api(error.code)
            return false
        case .offline:
            deleteError = .offline
            return false
        }
    }

    func dismissNotice() {
        notice = nil
    }
}
