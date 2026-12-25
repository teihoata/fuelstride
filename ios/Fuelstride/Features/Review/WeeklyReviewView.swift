import FuelstrideDesign
import FuelstrideKit
import SwiftUI

extension ReviewArea {
    var energy: Energy {
        switch self {
        case .training: .stride
        case .recovery: .dusk
        case .food: .fuel
        }
    }
}

/// The weekly review (`docs/DESIGN_LANGUAGE.md` §9.7): the headline finding, then the rest beneath.
struct WeeklyReviewView: View {
    @State private var model: WeeklyReviewViewModel
    @State private var isPlanningMeals = false
    @Environment(\.dismiss) private var dismiss

    init(model: WeeklyReviewViewModel? = nil) {
        if let model {
            _model = State(initialValue: model)
        } else {
            let service = LiveTrainingStack.shared.service
            _model = State(initialValue: WeeklyReviewViewModel { service.weeklyReview(weekStart: $0) })
        }
    }

    var body: some View {
        screen
            .navigationTitle("Your week")
            .modifier(HeroNavigationBar(isHero: hasHero))
            .energy(energy)
            .overlay(alignment: .bottom) { refreshNotice }
            .task { await model.loadIfNeeded() }
            .sheet(isPresented: $isPlanningMeals) {
                FuelGenerateWeekSheet(
                    services: FuelLiveEnvironment.services(baseURL: APIConfiguration.baseURL(in: .main))
                ) {
                    isPlanningMeals = false
                }
                .energy(.fuel)
            }
    }

    @ViewBuilder
    private var screen: some View {
        switch model.state {
        case .loading:
            WeeklyReviewLoadingView()
        case .empty:
            Screen {
                EmptyState(
                    title: "No review yet.",
                    message: "Your first one comes when your first week ends on Sunday."
                )
            }
        case .failed(let error):
            Screen {
                ErrorState(
                    title: error == .offline ? "You're offline." : "Couldn't load your week.",
                    message: message(for: error)
                ) {
                    Task { await model.reload() }
                }
            }
        case .content(let review):
            WeeklyReviewContent(
                review: review,
                onAct: act,
                onPrevious: { Task { await model.showPrevious() } },
                onNext: { Task { await model.showNext() } }
            )
        }
    }

    private var hasHero: Bool {
        switch model.state {
        case .loading, .content: true
        case .empty, .failed: false
        }
    }

    private var energy: Energy {
        if case .content(let review) = model.state, let headline = review.findings.first {
            return headline.area.energy
        }
        return .stride
    }

    @ViewBuilder
    private var refreshNotice: some View {
        if let failure = model.refreshFailure {
            RefreshNotice(failure: failure) {
                Task { await model.reload() }
            }
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
            .padding(.bottom, GeneratedTokens.Spacing.sm)
        }
    }

    private func message(for error: LoadError) -> String {
        switch error {
        case .offline: "Check your connection and try again."
        case .api(let error): error.message.isEmpty ? "Something went wrong. Try again." : error.message
        }
    }

    private func act(on suggestion: ReviewSuggestion) {
        switch suggestion.action {
        case .planMeals:
            isPlanningMeals = true
        case .askCoach:
            dismiss()
            CoachDraft.shared.ask(suggestion.message ?? "How was my week?")
        }
    }
}

/// Skeletons in the shape of the review, on its hero.
private struct WeeklyReviewLoadingView: View {
    var body: some View {
        Screen(.stride) {
            Skeleton(width: 160, height: 12, label: "Loading your week")
            Skeleton(width: 120, height: 84, shape: .sm, label: "Loading number")
            Skeleton(width: 260, height: 40, shape: .sm, label: "Loading headline")
                .padding(.bottom, GeneratedTokens.Spacing.xl)
        } content: {
            Skeleton(height: 120, shape: .lg, label: "Loading findings")
            Skeleton(height: 168, shape: .lg, label: "Loading suggestion")
            Skeleton(height: 96, shape: .lg, label: "Loading numbers")
        }
    }
}
