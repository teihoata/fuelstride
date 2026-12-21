import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The Train tab: the plan calendar, completed workouts, trends and plan generation.
struct TrainRootView: View {
    @State private var model: TrainViewModel?
    @State private var generationRequest: GenerationRequest?

    init() {
        _model = State(initialValue: nil)
    }

    init(model: TrainViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Group {
            if let model {
                TrainScreen(model: model) { proposal in
                    generationRequest = GenerationRequest(proposal: proposal)
                }
            } else {
                TrainScreen(model: TrainViewModel(previewState: .loading)) { _ in }
            }
        }
        .task {
            if model == nil {
                model = TrainViewModel(service: LiveTrainingStack.shared.service)
            }
            await model?.loadIfNeeded()
        }
        .sheet(item: $generationRequest) { request in
            LivePlanGenerationView(
                trainModel: model,
                initialProposal: request.proposal
            ) {
                generationRequest = nil
                Task { await model?.reload() }
            }
        }
    }
}

struct GenerationRequest: Identifiable {
    let id = UUID()
    let proposal: Proposal?
}

/// The Train screen switch over its single state shape.
struct TrainScreen: View {
    let model: TrainViewModel
    let onGenerate: (Proposal?) -> Void

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                TrainLoadingView()
            case .empty:
                TrainEmptyView(onGenerate: onGenerate, onRetry: reload)
            case .error(let error):
                TrainErrorView(error: error, onRetry: reload)
            case .content(let content, let isStale):
                TrainContentColumn(
                    model: model,
                    content: content,
                    isStale: isStale,
                    onGenerate: onGenerate
                )
            }
        }
        .navigationTitle("Train")
        .task {
            await model.loadIfNeeded()
        }
    }

    private func reload() {
        Task { await model.reload() }
    }
}

struct TrainLoadingView: View {
    var body: some View {
        Screen {
            Text("Loading Train", role: .titleLarge)
                .accessibilityAddTraits(.isHeader)
            Skeleton(height: 92, shape: .lg, label: "Loading week strip")
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 120, height: 12, label: "Loading plan")
                    Skeleton(width: 200, height: 24, shape: .sm, label: "Loading workout title")
                    Skeleton(height: 14, label: "Loading workout detail")
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 110, height: 12, label: "Loading trends")
                    Skeleton(height: 120, shape: .md, label: "Loading trend chart")
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 90, height: 12, label: "Loading history")
                    Skeleton(height: 40, shape: .sm, label: "Loading completed workout")
                }
            }
        }
    }
}

struct TrainEmptyView: View {
    let onGenerate: (Proposal?) -> Void
    let onRetry: () -> Void

    var body: some View {
        Screen {
            EmptyState(
                title: "No training yet",
                message: "Generate a plan or sync a workout to see your training here.",
                systemImage: .train,
                actionTitle: "Generate a plan"
            ) {
                onGenerate(nil)
            }
            Button("Refresh", variant: .outlined, fillsWidth: true) {
                onRetry()
            }
        }
    }
}

struct TrainErrorView: View {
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
        case .api: "Couldn't load Train"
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
