import FuelstrideDesign
import SwiftUI

/// The Shop tab. Builds the live service from the app environment and hands it
/// to the list screen.
struct ShopRootView: View {
    @Environment(AppEnvironment.self) private var environment
    @State private var model: ShopListViewModel?

    var body: some View {
        Group {
            if let model {
                ShopListScreen(model: model)
            } else {
                Screen {
                    ShopListLoading()
                }
                .navigationTitle("Shop")
                .fieldTopBar(.fuel)
            }
        }
        .energy(.fuel)
        .task {
            await loadModel()
        }
    }

    @MainActor
    private func loadModel() async {
        if model == nil {
            model = ShopListViewModel(
                service: LiveShopService.live(baseURL: environment.apiBaseURL)
            )
        }
        await model?.load()
    }
}
