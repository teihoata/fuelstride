import FuelstrideDesign
import SwiftUI

/// The five-tab shell, with settings as a modal entry point from Today.
///
/// Uses the system `TabView` with the generated custom glyphs (outline, filled when selected) and
/// tints the chrome with the selected tab's energy colour.
struct MainTabView: View {
    @State private var selectedTab = AppTab.today
    @State private var isShowingSettings = false

    @Environment(\.scheme) private var scheme

    var body: some View {
        TabView(selection: $selectedTab) {
            ForEach(AppTab.allCases) { tab in
                tabRoot(for: tab)
                    .tabItem {
                        Label {
                            SwiftUI.Text(tab.title)
                        } icon: {
                            Image(uiImage: TabGlyph.image(glyph: tab.glyph, isFilled: selectedTab == tab))
                        }
                    }
                    .tag(tab)
            }
        }
        .modifier(MinimisingTabBar())
        .tint(scheme.accentColor(selectedTab.energy))
        .fuelstrideSensoryFeedback(.selection, trigger: selectedTab)
        .onChange(of: CoachDraft.shared.text) { _, text in
            if text != nil { selectedTab = .coach }
        }
        .sheet(isPresented: $isShowingSettings) {
            NavigationStack {
                SettingsRootView()
            }
        }
    }

    @ViewBuilder
    private func tabRoot(for tab: AppTab) -> some View {
        switch tab {
        case .today:
            NavigationStack {
                TodayRootView(
                    onOpenSettings: { isShowingSettings = true },
                    onOpenTab: { selectedTab = $0 }
                )
            }
        case .train:
            NavigationStack { TrainRootView() }
        case .fuel:
            NavigationStack { FuelRootView() }
        case .shop:
            NavigationStack { ShopRootView() }
        case .coach:
            NavigationStack { CoachRootView() }
        }
    }
}

/// On iOS 26 the glass tab bar shrinks out of the way while content scrolls down.
private struct MinimisingTabBar: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content.tabBarMinimizeBehavior(.onScrollDown)
        } else {
            content
        }
    }
}
