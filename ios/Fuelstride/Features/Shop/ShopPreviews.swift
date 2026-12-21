import SwiftUI

#Preview("Shop list · Loading") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopListScreen(model: ShopPreviewSupport.listModel(state: .loading))
        }
    }
}

#Preview("Shop list · Content · Light") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopListScreen(
                model: ShopPreviewSupport.listModel(
                    state: .content(ShopPreviewData.list, isStale: false)
                )
            )
        }
    }
}

#Preview("Shop list · Content · Dark") {
    ShopPreviewShell(.dark) {
        NavigationStack {
            ShopListScreen(
                model: ShopPreviewSupport.listModel(
                    state: .content(ShopPreviewData.list, isStale: false)
                )
            )
        }
    }
}

#Preview("Shop list · Content · Largest text") {
    ShopPreviewShell(.largestText) {
        NavigationStack {
            ShopListScreen(
                model: ShopPreviewSupport.listModel(
                    state: .content(ShopPreviewData.list, isStale: false)
                )
            )
        }
    }
}

#Preview("Shop list · Offline saved list") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopListScreen(
                model: ShopPreviewSupport.listModel(
                    state: .content(ShopPreviewData.checkedList, isStale: true),
                    pending: [ShopPreviewData.bananasID: true],
                    notice: ShopNotice(
                        kind: .warning,
                        title: "Saved on this phone",
                        message: "Ticked items will sync when you're back online."
                    )
                )
            )
        }
    }
}

#Preview("Shop list · Empty") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopListScreen(model: ShopPreviewSupport.listModel(state: .empty))
        }
    }
}

#Preview("Shop list · Offline error") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopListScreen(model: ShopPreviewSupport.listModel(state: .error(.offline)))
        }
    }
}

#Preview("Pantry · Content · Light") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopPantryScreen(
                model: ShopPreviewSupport.pantryModel(
                    state: .content(ShopPreviewData.pantryItems, isStale: false)
                ),
                autoLoad: false
            )
        }
    }
}

#Preview("Pantry · Content · Dark") {
    ShopPreviewShell(.dark) {
        NavigationStack {
            ShopPantryScreen(
                model: ShopPreviewSupport.pantryModel(
                    state: .content(ShopPreviewData.pantryItems, isStale: false)
                ),
                autoLoad: false
            )
        }
    }
}

#Preview("Pantry · Content · Largest text") {
    ShopPreviewShell(.largestText) {
        NavigationStack {
            ShopPantryScreen(
                model: ShopPreviewSupport.pantryModel(
                    state: .content(ShopPreviewData.pantryItems, isStale: false)
                ),
                autoLoad: false
            )
        }
    }
}

#Preview("Pantry · Empty") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopPantryScreen(model: ShopPreviewSupport.pantryModel(state: .empty), autoLoad: false)
        }
    }
}

#Preview("Pantry · Loading") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopPantryScreen(model: ShopPreviewSupport.pantryModel(state: .loading), autoLoad: false)
        }
    }
}

#Preview("Pantry · Offline error") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopPantryScreen(
                model: ShopPreviewSupport.pantryModel(state: .error(.offline)),
                autoLoad: false
            )
        }
    }
}
