import SwiftUI

/// The five-tab shell, with settings as a modal entry point from Today.
struct MainTabView: View {
    @State private var selectedTab = AppTab.today
    @State private var isShowingSettings = false

    var body: some View {
        TabView(selection: $selectedTab) {
            ForEach(AppTab.allCases) { tab in
                tabRoot(for: tab)
                    .tabItem {
                        Label(tab.title, systemImage: tab.systemImage)
                    }
                    .tag(tab)
            }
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
                TodayRootView { isShowingSettings = true }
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
