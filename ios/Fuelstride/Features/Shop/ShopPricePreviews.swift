import SwiftUI

#Preview("Price book · Empty") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopPriceBookScreen(model: ShopPreviewSupport.priceBookModel(state: .empty))
        }
    }
}

#Preview("Price book · Saved · Light") {
    ShopPreviewShell(.light) {
        NavigationStack {
            ShopPriceBookScreen(
                model: ShopPreviewSupport.priceBookModel(
                    state: .content([ShopPreviewData.savedPrice], isStale: false)
                )
            )
        }
    }
}

#Preview("Price book · Saved · Dark") {
    ShopPreviewShell(.dark) {
        NavigationStack {
            ShopPriceBookScreen(
                model: ShopPreviewSupport.priceBookModel(
                    state: .content([ShopPreviewData.savedPrice], isStale: false)
                )
            )
        }
    }
}

#Preview("Price book · Saved · Largest text") {
    ShopPreviewShell(.largestText) {
        NavigationStack {
            ShopPriceBookScreen(
                model: ShopPreviewSupport.priceBookModel(
                    state: .content([ShopPreviewData.savedPrice], isStale: false)
                )
            )
        }
    }
}

#Preview("Receipt scan · Idle") {
    ShopPreviewShell(.light) {
        ShopReceiptScreen(model: ShopPreviewSupport.receiptModel(state: .idle)) {}
    }
}

#Preview("Receipt scan · Processing") {
    ShopPreviewShell(.light) {
        ShopReceiptScreen(model: ShopPreviewSupport.receiptModel(state: .processing)) {}
    }
}

#Preview("Receipt scan · Review · Light") {
    ShopPreviewShell(.light) {
        ShopReceiptScreen(
            model: ShopPreviewSupport.receiptModel(
                state: .review(ShopPreviewData.receiptLines)
            )
        ) {}
    }
}

#Preview("Receipt scan · Review · Dark") {
    ShopPreviewShell(.dark) {
        ShopReceiptScreen(
            model: ShopPreviewSupport.receiptModel(
                state: .review(ShopPreviewData.receiptLines)
            )
        ) {}
    }
}

#Preview("Receipt scan · Review · Largest text") {
    ShopPreviewShell(.largestText) {
        ShopReceiptScreen(
            model: ShopPreviewSupport.receiptModel(
                state: .review(ShopPreviewData.receiptLines)
            )
        ) {}
    }
}

#Preview("Receipt scan · No lines") {
    ShopPreviewShell(.light) {
        ShopReceiptScreen(model: ShopPreviewSupport.receiptModel(state: .empty)) {}
    }
}

#Preview("Receipt scan · Error") {
    ShopPreviewShell(.light) {
        ShopReceiptScreen(
            model: ShopPreviewSupport.receiptModel(
                state: .error(.message("The receipt could not be read."))
            )
        ) {}
    }
}

#Preview("Receipt scan · AI unavailable · Light") {
    ShopPreviewShell(.light) {
        ShopReceiptScreen(
            model: ShopPreviewSupport.receiptModel(state: .error(.unavailable))
        ) {}
    }
}

#Preview("Receipt scan · AI unavailable · Dark") {
    ShopPreviewShell(.dark) {
        ShopReceiptScreen(
            model: ShopPreviewSupport.receiptModel(state: .error(.unavailable))
        ) {}
    }
}

#Preview("Receipt scan · AI unavailable · Largest text") {
    ShopPreviewShell(.largestText) {
        ShopReceiptScreen(
            model: ShopPreviewSupport.receiptModel(state: .error(.unavailable))
        ) {}
    }
}

#Preview("Receipt scan · Saved") {
    ShopPreviewShell(.light) {
        ShopReceiptScreen(model: ShopPreviewSupport.receiptModel(state: .saved(count: 2))) {}
    }
}
