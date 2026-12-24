import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The goal in use, opening the form filled in.
struct GoalRow: View {
    @State private var model = GoalRowModel()
    @State private var editor: GoalEditorItem?

    @Environment(\.previewGoalState) private var previewState

    var body: some View {
        ListGroup {
            ListRow(
                "Goal",
                subtitle: GoalRowModel.subtitle(previewState ?? model.state),
                systemImage: .plan,
                showsChevron: true,
                showsDivider: false,
                iconEnergy: .stride
            ) {
                if case .failed = model.state {
                    Task { await model.load() }
                } else {
                    let feature = GoalFeature.live
                    editor = GoalEditorItem(model: feature.makeEditor(), feature: feature)
                }
            }
        }
        .task {
            if previewState == nil {
                await model.load()
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .goalChanged)) { _ in
            Task { await model.load() }
        }
        .sheet(item: $editor) { item in
            GoalEditorSheet(model: item.model, feature: item.feature) {
                editor = nil
                Task { await model.load() }
            }
        }
    }
}

struct GoalEditorItem: Identifiable {
    let model: GoalEditorViewModel
    let feature: GoalFeature
    var id: ObjectIdentifier { ObjectIdentifier(model) }
}

extension EnvironmentValues {
    /// A fixed goal row for previews and rendered images; nil loads the real goal.
    @Entry var previewGoalState: GoalRowModel.State?
}
