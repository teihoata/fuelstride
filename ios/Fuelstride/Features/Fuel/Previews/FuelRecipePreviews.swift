import SwiftUI

#Preview("Recipe · Loading · Light") {
    FuelPreviewHost(.light) { FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(.loading)) }
}

#Preview("Recipe · Loading · Dark") {
    FuelPreviewHost(.dark) { FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(.loading)) }
}

#Preview("Recipe · Content · Light") {
    FuelPreviewHost(.light) {
        FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(
            .content(FuelPreviewData.recipeDetailModel, isStale: false)
        ))
    }
}

#Preview("Recipe · Content · Dark") {
    FuelPreviewHost(.dark) {
        FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(
            .content(FuelPreviewData.recipeDetailModel, isStale: false)
        ))
    }
}

#Preview("Recipe · Content · Largest text") {
    FuelPreviewHost(.largestText) {
        FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(
            .content(FuelPreviewData.recipeDetailModel, isStale: false)
        ))
    }
}

#Preview("Recipe · Saved data · Light") {
    FuelPreviewHost(.light) {
        FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(
            .content(FuelPreviewData.recipeDetailModel, isStale: true)
        ))
    }
}

#Preview("Recipe · Saved data · Dark") {
    FuelPreviewHost(.dark) {
        FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(
            .content(FuelPreviewData.recipeDetailModel, isStale: true)
        ))
    }
}

#Preview("Recipe · Empty · Light") {
    FuelPreviewHost(.light) { FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(.empty)) }
}

#Preview("Recipe · Empty · Dark") {
    FuelPreviewHost(.dark) { FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(.empty)) }
}

#Preview("Recipe · Offline · Light") {
    FuelPreviewHost(.light) { FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(.error(.offline))) }
}

#Preview("Recipe · Offline · Dark") {
    FuelPreviewHost(.dark) { FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(.error(.offline))) }
}

#Preview("Recipe · Error · Light") {
    FuelPreviewHost(.light) {
        FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(
            .error(.api("The recipe could not be loaded right now."))
        ))
    }
}

#Preview("Recipe · Error · Dark") {
    FuelPreviewHost(.dark) {
        FuelRecipeDetailView(model: FuelPreviewData.recipeDetail(
            .error(.api("The recipe could not be loaded right now."))
        ))
    }
}
