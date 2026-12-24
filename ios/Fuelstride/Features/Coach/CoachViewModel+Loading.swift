import Foundation
import FuelstrideKit

extension CoachViewModel {
    func load() async {
        screen = .loading
        composerError = nil
        guard await consentAllowsChat() else { return }
        await loadThreadList()
    }

    func consentAllowsChat() async -> Bool {
        let consentState = await lastState(service.consent())
        switch consentState {
        case .content(let consent, _):
            if consent.aiProcessing { return true }
            screen = .noConsent
            return false
        case .empty:
            screen = .noConsent
            return false
        case .error(let error):
            if handleGate(error) { return false }
            screen = .error(errorState(for: error))
            return false
        case .loading, .refreshFailed:
            screen = .error(.message("The coach could not check your AI setting. Try again."))
            return false
        }
    }

    // swiftlint:disable:next cyclomatic_complexity
    func loadThreadList() async {
        var loadedThread: CoachThread?
        var stale = false
        var loadError: LoadError?
        var threadError: LoadError?
        refreshes = RefreshTracker()
        for await state in service.threads() {
            if refreshes.record("threads", state) { continue }
            switch state {
            case .loading, .refreshFailed:
                break
            case .content(let page, let isStale):
                loadError = nil
                stale = isStale
                if let thread = page.items.first {
                    let error = await loadThread(id: thread.id)
                    if let error, !error.isNotFound {
                        if handleGate(error) { return }
                        threadError = error
                        if !isStale {
                            screen = .error(errorState(for: error))
                            return
                        }
                        loadedThread = nil
                        threadId = nil
                    } else if error != nil {
                        // The thread is gone: there is no conversation to show.
                        loadedThread = nil
                        threadId = nil
                        messages = []
                        threadError = nil
                    } else {
                        loadedThread = thread
                        threadId = thread.id
                        threadError = nil
                    }
                } else {
                    loadedThread = nil
                    threadId = nil
                    messages = []
                    threadError = nil
                }
            case .empty:
                loadError = nil
                loadedThread = nil
                threadId = nil
                messages = []
                stale = false
                threadError = nil
            case .error(let error):
                loadError = error
            }
        }
        await showThreads(loadedThread: loadedThread, stale: stale, loadError: loadError, threadError: threadError)
    }

    private func showThreads(
        loadedThread: CoachThread?,
        stale: Bool,
        loadError: LoadError?,
        threadError: LoadError?
    ) async {
        if let loadError {
            if handleGate(loadError) { return }
            screen = .error(errorState(for: loadError))
            return
        }
        if loadedThread != nil {
            isStale = stale
            await loadPendingProposals()
            screen = .content
        } else if let threadError {
            isStale = false
            screen = .error(errorState(for: threadError))
        } else {
            isStale = false
            messages = []
            screen = .empty
        }
    }

    func loadThread(id: String) async -> LoadError? {
        var failure: LoadError?
        for await state in service.thread(id: id) {
            if refreshes.record("thread", state) { continue }
            switch state {
            case .loading, .refreshFailed:
                break
            case .content(let detail, let stale):
                failure = nil
                isStale = stale
                messages = detail.messages.map { CoachMessageItem(message: $0) }
            case .empty:
                failure = nil
                messages = []
            case .error(let error):
                failure = error
            }
        }
        return failure
    }

    func loadPendingProposals() async {
        var state: Loadable<ProposalListResponse> = .loading
        for await update in service.pendingProposals() {
            if refreshes.record("proposals", update) { continue }
            state = update
        }
        switch state {
        case .content(let page, _):
            let existing = Set(messages.flatMap { $0.proposals.map(\.id) })
            let cards = page.items
                .filter { !existing.contains($0.id) }
                .map { CoachProposalItem(proposal: $0) }
            if !cards.isEmpty {
                messages.append(CoachMessageItem(
                    id: "pending-proposals",
                    role: .assistant,
                    text: "",
                    proposals: cards
                ))
            }
        case .error(let error):
            _ = handleGate(error)
        case .loading, .empty, .refreshFailed:
            break
        }
    }
}
