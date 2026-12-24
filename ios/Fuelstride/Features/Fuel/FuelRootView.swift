import FuelstrideDesign
import SwiftUI

/// The Fuel tab: nutrition targets, meals, recipes, swapping and week generation.
struct FuelRootView: View {
    @State private var model: FuelViewModel

    init(model: FuelViewModel? = nil) {
        if let model {
            _model = State(initialValue: model)
        } else {
            let services = FuelLiveEnvironment.services(baseURL: APIConfiguration.baseURL(in: .main))
            _model = State(initialValue: FuelViewModel(services: services))
        }
    }

    var body: some View {
        FuelHomeView(model: model)
            .onReceive(NotificationCenter.default.publisher(for: AppServices.planStopped)) { _ in
                guard model.hasLoaded else { return }
                Task { await model.load() }
            }
            .onReceive(NotificationCenter.default.publisher(for: .goalChanged)) { _ in
                Task { await model.load() }
            }
    }
}
