import SwiftUI

#Preview("Swap · Loading · Light") {
    FuelPreviewHost(.light) { FuelSwapMealView(model: FuelPreviewData.swap(.loading)) }
}

#Preview("Swap · Loading · Dark") {
    FuelPreviewHost(.dark) { FuelSwapMealView(model: FuelPreviewData.swap(.loading)) }
}

#Preview("Swap · Content · Light") {
    FuelPreviewHost(.light) {
        FuelSwapMealView(model: FuelPreviewData.swap(
            .content(FuelPreviewData.swapContent, isStale: false)
        ))
    }
}

#Preview("Swap · Content · Dark") {
    FuelPreviewHost(.dark) {
        FuelSwapMealView(model: FuelPreviewData.swap(
            .content(FuelPreviewData.swapContent, isStale: false)
        ))
    }
}

#Preview("Swap · Content · Largest text") {
    FuelPreviewHost(.largestText) {
        FuelSwapMealView(model: FuelPreviewData.swap(
            .content(FuelPreviewData.swapContent, isStale: false)
        ))
    }
}

#Preview("Swap · Saved data · Light") {
    FuelPreviewHost(.light) {
        FuelSwapMealView(model: FuelPreviewData.swap(
            .content(FuelPreviewData.swapContent, isStale: true)
        ))
    }
}

#Preview("Swap · Saved data · Dark") {
    FuelPreviewHost(.dark) {
        FuelSwapMealView(model: FuelPreviewData.swap(
            .content(FuelPreviewData.swapContent, isStale: true)
        ))
    }
}

#Preview("Swap · Empty · Light") {
    FuelPreviewHost(.light) { FuelSwapMealView(model: FuelPreviewData.swap(.empty)) }
}

#Preview("Swap · Empty · Dark") {
    FuelPreviewHost(.dark) { FuelSwapMealView(model: FuelPreviewData.swap(.empty)) }
}

#Preview("Swap · Saving · Light") {
    FuelPreviewHost(.light) {
        FuelSwapMealView(model: FuelPreviewData.swap(.saving(FuelPreviewData.swapContent)))
    }
}

#Preview("Swap · Saving · Dark") {
    FuelPreviewHost(.dark) {
        FuelSwapMealView(model: FuelPreviewData.swap(.saving(FuelPreviewData.swapContent)))
    }
}

#Preview("Swap · Saved · Light") {
    FuelPreviewHost(.light) {
        FuelSwapMealView(model: FuelPreviewData.swap(.saved(FuelPreviewData.plan)))
    }
}

#Preview("Swap · Saved · Dark") {
    FuelPreviewHost(.dark) {
        FuelSwapMealView(model: FuelPreviewData.swap(.saved(FuelPreviewData.plan)))
    }
}

#Preview("Swap · Offline · Light") {
    FuelPreviewHost(.light) { FuelSwapMealView(model: FuelPreviewData.swap(.error(.offline))) }
}

#Preview("Swap · Offline · Dark") {
    FuelPreviewHost(.dark) { FuelSwapMealView(model: FuelPreviewData.swap(.error(.offline))) }
}

#Preview("Swap · Error · Light") {
    FuelPreviewHost(.light) {
        FuelSwapMealView(model: FuelPreviewData.swap(
            .error(.api("Recipes could not be loaded right now."))
        ))
    }
}

#Preview("Swap · Error · Dark") {
    FuelPreviewHost(.dark) {
        FuelSwapMealView(model: FuelPreviewData.swap(
            .error(.api("Recipes could not be loaded right now."))
        ))
    }
}
