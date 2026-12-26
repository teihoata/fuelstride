import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The Today tab: the day's training, recovery and food at a glance.
struct TodayRootView: View {
    let onOpenSettings: () -> Void
    let onOpenTab: (AppTab) -> Void
    @State private var model: TodayViewModel?
    @State private var isShowingReview = false
    @Environment(AppEnvironment.self) private var environment
    @Environment(\.scenePhase) private var scenePhase

    init(onOpenSettings: @escaping () -> Void, onOpenTab: @escaping (AppTab) -> Void) {
        self.onOpenSettings = onOpenSettings
        self.onOpenTab = onOpenTab
        _model = State(initialValue: nil)
    }

    var body: some View {
        TodayScreen(
            model: model ?? TodayViewModel(previewState: .loading),
            onOpenSettings: onOpenSettings,
            onOpenTab: onOpenTab
        ) {
            isShowingReview = true
        }
        .navigationDestination(isPresented: $isShowingReview) { WeeklyReviewView() }
        .onChange(of: isShowingReview) { _, isShowing in
            // Opened, so its card goes.
            if !isShowing { model?.recomputeState() }
        }
        .onReceive(NotificationCenter.default.publisher(for: AppServices.planStopped)) { _ in
            Task { await model?.reload() }
        }
        .onReceive(NotificationCenter.default.publisher(for: .goalChanged)) { _ in
            Task { await model?.reload() }
        }
        .onReceive(NotificationCenter.default.publisher(for: AppServices.healthUploaded)) { _ in
            Task { await model?.trainingUploaded() }
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            Task { await model?.refreshTraining() }
        }
        .task {
            if model == nil {
                model = TodayViewModel(
                    service: LiveTrainingStack.shared.service,
                    shop: LiveShopService.live(baseURL: environment.apiBaseURL)
                )
                await model?.loadIfNeeded()
            } else {
                // Coming back to the tab: the list may have been ticked off since.
                await model?.refreshShop()
                await model?.refreshTraining()
            }
        }
    }
}

/// The Today screen switch over its single state shape, under a navigation bar that is clear
/// over the hero and turns to glass once content scrolls beneath it.
struct TodayScreen: View {
    let model: TodayViewModel
    let onOpenSettings: () -> Void
    var onOpenTab: (AppTab) -> Void = { _ in }
    var onOpenReview: () -> Void = {}

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen
    @State private var isScrolled = false

    var body: some View {
        GeometryReader { geometry in
            // The safe area includes the 44-point bar; the hero's date sits level with it.
            let topInset = isFrozen ? 54 : max(geometry.safeAreaInsets.top - 44, 20)
            scrolling(topInset: topInset)
        }
        .background(scheme.color(.surface).ignoresSafeArea())
        .foregroundStyle(scheme.color(.onSurface))
        .energy(energy)
        .overlay(alignment: .bottom) { refreshNotice }
        .navigationTitle("Today")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .principal) {
                // The hero's date and statement are the title.
                Color.clear
                    .frame(width: 1, height: 1)
                    .accessibilityHidden(true)
            }
            avatarItem
        }
        .toolbarBackground(.visible, for: .navigationBar)
        .toolbarBackground(barStyle, for: .navigationBar)
        .toolbarColorScheme(showsHeroUnderBar ? .dark : nil, for: .navigationBar)
        .task {
            await model.loadIfNeeded()
        }
    }

    @ViewBuilder
    private func scrolling(topInset: CGFloat) -> some View {
        if isFrozen {
            // A rendered image cannot draw a scroll view.
            column(topInset: topInset)
                .fixedSize(horizontal: false, vertical: true)
        } else {
            ScrollView {
                column(topInset: topInset)
                    .background(alignment: .top) { scrollProbe }
            }
            .coordinateSpace(name: Self.space)
            .onPreferenceChange(ScrollOffsetKey.self) { offset in
                Task { @MainActor in
                    isScrolled = offset < -8
                }
            }
            .ignoresSafeArea(edges: .top)
            .modifier(ClearTopEdge(isClear: showsHeroUnderBar))
        }
    }

    private static let space = "today"

    private var scrollProbe: some View {
        GeometryReader { proxy in
            Color.clear.preference(key: ScrollOffsetKey.self, value: proxy.frame(in: .named(Self.space)).minY)
        }
        .frame(height: 0)
    }

    @ViewBuilder
    private func column(topInset: CGFloat) -> some View {
        switch model.state {
        case .loading:
            TodayLoadingView(topInset: topInset)
        case .empty:
            notice(topInset: topInset) { TodayEmptyView(onRetry: reload) }
        case .error(let error):
            notice(topInset: topInset) { TodayErrorView(error: error, onRetry: reload) }
        case .content(let content, _):
            TodayContentColumn(
                model: model,
                content: content,
                topInset: topInset,
                onOpenSettings: onOpenSettings,
                onOpenTab: onOpenTab,
                onOpenReview: onOpenReview
            )
        }
    }

    private func notice<Notice: View>(
        topInset: CGFloat,
        @ViewBuilder _ content: () -> Notice
    ) -> some View {
        TodayNoticeView(
            topInset: topInset,
            inlineAvatar: isFrozen,
            onOpenSettings: onOpenSettings,
            notice: content
        )
    }

    private var energy: Energy {
        if case .content(let content, _) = model.state {
            return content.heroEnergy
        }
        return .stride
    }

    private var showsHeroUnderBar: Bool {
        guard !isScrolled else { return false }
        switch model.state {
        case .content, .loading: return true
        case .empty, .error: return false
        }
    }

    private var barStyle: AnyShapeStyle {
        isScrolled ? AnyShapeStyle(.bar) : AnyShapeStyle(Color.clear)
    }

    private var initials: String? {
        if case .content(let content, _) = model.state {
            return content.initials
        }
        return nil
    }

    @ToolbarContentBuilder
    private var avatarItem: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            if #available(iOS 26.0, *) {
                AvatarButton(initials: initials, inSystemGlass: true, action: onOpenSettings)
            } else {
                AvatarButton(initials: initials, action: onOpenSettings)
            }
        }
    }

    @ViewBuilder
    private var refreshNotice: some View {
        if let failure = model.refreshFailure, model.state != .loading {
            RefreshNotice(failure: failure, onRetry: reload)
                .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
                .padding(.bottom, GeneratedTokens.Spacing.sm)
        }
    }

    private func reload() {
        Task { await model.reload() }
    }
}

/// Keeps iOS 26's scroll edge effect from washing out the hero under the status bar.
private struct ClearTopEdge: ViewModifier {
    let isClear: Bool

    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content.scrollEdgeEffectHidden(isClear, for: .top)
        } else {
            content
        }
    }
}

private struct ScrollOffsetKey: PreferenceKey {
    static let defaultValue: CGFloat = 0

    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
        value = nextValue()
    }
}
