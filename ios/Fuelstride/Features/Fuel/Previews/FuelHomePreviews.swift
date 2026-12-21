import SwiftUI

#Preview("Fuel · Loading · Light") {
    FuelPreviewHost(.light) { FuelHomeView(model: FuelPreviewData.home(.loading)) }
}

#Preview("Fuel · Loading · Dark") {
    FuelPreviewHost(.dark) { FuelHomeView(model: FuelPreviewData.home(.loading)) }
}

#Preview("Fuel · Content · Light") {
    FuelPreviewHost(.light) {
        FuelHomeView(model: FuelPreviewData.home(.content(FuelPreviewData.dayModel, isStale: false)))
    }
}

#Preview("Fuel · Content · Dark") {
    FuelPreviewHost(.dark) {
        FuelHomeView(model: FuelPreviewData.home(.content(FuelPreviewData.dayModel, isStale: false)))
    }
}

#Preview("Fuel · Content · Largest text") {
    FuelPreviewHost(.largestText) {
        FuelHomeView(model: FuelPreviewData.home(.content(FuelPreviewData.dayModel, isStale: false)))
    }
}

#Preview("Fuel · Saved data · Light") {
    FuelPreviewHost(.light) {
        FuelHomeView(model: FuelPreviewData.home(.content(FuelPreviewData.dayModel, isStale: true)))
    }
}

#Preview("Fuel · Saved data · Dark") {
    FuelPreviewHost(.dark) {
        FuelHomeView(model: FuelPreviewData.home(.content(FuelPreviewData.dayModel, isStale: true)))
    }
}

#Preview("Fuel · Empty · Light") {
    FuelPreviewHost(.light) { FuelHomeView(model: FuelPreviewData.home(.empty)) }
}

#Preview("Fuel · Empty · Dark") {
    FuelPreviewHost(.dark) { FuelHomeView(model: FuelPreviewData.home(.empty)) }
}

#Preview("Fuel · Offline · Light") {
    FuelPreviewHost(.light) { FuelHomeView(model: FuelPreviewData.home(.error(.offline))) }
}

#Preview("Fuel · Offline · Dark") {
    FuelPreviewHost(.dark) { FuelHomeView(model: FuelPreviewData.home(.error(.offline))) }
}

#Preview("Fuel · Error · Light") {
    FuelPreviewHost(.light) {
        FuelHomeView(model: FuelPreviewData.home(.error(.api("The nutrition service is not available right now."))))
    }
}

#Preview("Fuel · Error · Dark") {
    FuelPreviewHost(.dark) {
        FuelHomeView(model: FuelPreviewData.home(.error(.api("The nutrition service is not available right now."))))
    }
}
