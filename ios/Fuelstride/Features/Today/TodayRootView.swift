import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The Today tab: the day's training, recovery and food at a glance.
struct TodayRootView: View {
    let onOpenSettings: () -> Void
    @State private var model: TodayViewModel?

    init(onOpenSettings: @escaping () -> Void) {
        self.onOpenSettings = onOpenSettings
        _model = State(initialValue: nil)
    }

    init(model: TodayViewModel, onOpenSettings: @escaping () -> Void = {}) {
        self.onOpenSettings = onOpenSettings
        _model = State(initialValue: model)
    }

    var body: some View {
        Group {
            if let model {
                TodayScreen(model: model, onOpenSettings: onOpenSettings)
            } else {
                TodayScreen(
                    model: TodayViewModel(previewState: .loading),
                    onOpenSettings: onOpenSettings
                )
            }
        }
        .task {
            if model == nil {
                model = TodayViewModel(service: LiveTrainingStack.shared.service)
            }
            await model?.loadIfNeeded()
        }
    }
}

/// The Today screen switch over its single state shape.
struct TodayScreen: View {
    let model: TodayViewModel
    let onOpenSettings: () -> Void

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                TodayLoadingView()
            case .empty:
                TodayEmptyView(onRetry: reload)
            case .error(let error):
                TodayErrorView(error: error, onRetry: reload)
            case .content(let content, let isStale):
                TodayContentColumn(model: model, content: content, isStale: isStale)
            }
        }
        .navigationTitle("Today")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                IconButton(.account, accessibilityLabel: "Settings", action: onOpenSettings)
            }
        }
        .task {
            await model.loadIfNeeded()
        }
    }

    private func reload() {
        Task { await model.reload() }
    }
}

struct TodayLoadingView: View {
    var body: some View {
        Screen {
            Text("Loading Today", role: .titleLarge)
                .accessibilityAddTraits(.isHeader)
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 120, height: 12, label: "Loading readiness")
                    Skeleton(width: 72, height: 36, shape: .sm, label: "Loading readiness score")
                    Skeleton(height: 14, label: "Loading readiness drivers")
                    Skeleton(width: 220, height: 14, label: "Loading readiness drivers")
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 140, height: 12, label: "Loading workout")
                    Skeleton(width: 200, height: 24, shape: .sm, label: "Loading workout title")
                    Skeleton(height: 14, label: "Loading workout detail")
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 90, height: 12, label: "Loading fuel")
                    Skeleton(width: 160, height: 24, shape: .sm, label: "Loading fuel target")
                    Skeleton(height: 14, label: "Loading meals")
                }
            }
        }
    }
}

struct TodayEmptyView: View {
    let onRetry: () -> Void

    var body: some View {
        Screen {
            EmptyState(
                title: "Nothing to show for today yet",
                message: "Connect a source or generate a plan in Train, then check back.",
                systemImage: .today,
                actionTitle: "Refresh"
            ) {
                onRetry()
            }
        }
    }
}

struct TodayErrorView: View {
    let error: LoadError
    let onRetry: () -> Void

    var body: some View {
        Screen {
            ErrorState(
                title: title,
                message: message,
                systemImage: .warning,
                retryTitle: "Try again"
            ) {
                onRetry()
            }
        }
    }

    private var title: String {
        switch error {
        case .offline: "You're offline"
        case .api: "Couldn't load Today"
        }
    }

    private var message: String {
        switch error {
        case .offline:
            "Connect to the internet and try again. Saved data will show when you reconnect."
        case .api(let apiError):
            apiError.message
        }
    }
}
