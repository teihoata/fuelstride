import SwiftUI

#Preview("Add week · Ready · Light") {
    FuelPreviewHost(.light) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.ready(FuelPreviewData.weekSummary)))
    }
}

#Preview("Add week · Ready · Dark") {
    FuelPreviewHost(.dark) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.ready(FuelPreviewData.weekSummary)))
    }
}

#Preview("Add week · Ready · Largest text") {
    FuelPreviewHost(.largestText) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.ready(FuelPreviewData.weekSummary)))
    }
}

#Preview("Add week · Adding · Light") {
    FuelPreviewHost(.light) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.adding(FuelPreviewData.weekSummary)))
    }
}

#Preview("Add week · Adding · Dark") {
    FuelPreviewHost(.dark) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.adding(FuelPreviewData.weekSummary)))
    }
}

#Preview("Add week · Added · Light") {
    FuelPreviewHost(.light) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.added(FuelPreviewData.groceryList)))
    }
}

#Preview("Add week · Added · Dark") {
    FuelPreviewHost(.dark) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.added(FuelPreviewData.groceryList)))
    }
}

#Preview("Add week · Empty · Light") {
    FuelPreviewHost(.light) { FuelAddWeekSheet(model: FuelPreviewData.addWeek(.empty)) }
}

#Preview("Add week · Empty · Dark") {
    FuelPreviewHost(.dark) { FuelAddWeekSheet(model: FuelPreviewData.addWeek(.empty)) }
}

#Preview("Add week · Offline · Light") {
    FuelPreviewHost(.light) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.error(.offline)))
    }
}

#Preview("Add week · Offline · Dark") {
    FuelPreviewHost(.dark) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(.error(.offline)))
    }
}

#Preview("Add week · Error · Light") {
    FuelPreviewHost(.light) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(
            .error(.api("The grocery list could not be built right now."))
        ))
    }
}

#Preview("Add week · Error · Dark") {
    FuelPreviewHost(.dark) {
        FuelAddWeekSheet(model: FuelPreviewData.addWeek(
            .error(.api("The grocery list could not be built right now."))
        ))
    }
}
