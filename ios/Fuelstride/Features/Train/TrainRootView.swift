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
        .onReceive(NotificationCenter.default.publisher(for: .goalChanged)) { _ in
            Task { await model?.reload() }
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
            case .content(let content, _):
                TrainContentColumn(
                    model: model,
                    content: content,
                    onGenerate: onGenerate
                )
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            // With content, the notice sits with the content column's other notices.
            if model.state == .empty, let failure = model.refreshFailure {
                RefreshNotice(failure: failure, onRetry: reload)
                    .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                    .padding(.bottom, GeneratedTokens.Spacing.sm)
            }
        }
        .navigationTitle("Train")
        .modifier(HeroNavigationBar(isHero: hasHero))
        .energy(.stride)
        .task {
            await model.loadIfNeeded()
        }
    }

    private var hasHero: Bool {
        switch model.state {
        case .loading, .content: true
        case .empty, .error: false
        }
    }

    private func reload() {
        Task { await model.reload() }
    }
}
