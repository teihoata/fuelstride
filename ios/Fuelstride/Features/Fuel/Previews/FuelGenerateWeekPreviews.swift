import SwiftUI

#Preview("Generate · Loading · Light") {
    FuelPreviewHost(.light) { FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.loading)) }
}

#Preview("Generate · Loading · Dark") {
    FuelPreviewHost(.dark) { FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.loading)) }
}

#Preview("Generate · Preferences · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .preferences(FuelPreviewData.preferences, isStale: false)
        ))
    }
}

#Preview("Generate · Preferences · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .preferences(FuelPreviewData.preferences, isStale: false)
        ))
    }
}

#Preview("Generate · Preferences · Largest text") {
    FuelPreviewHost(.largestText) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .preferences(FuelPreviewData.preferences, isStale: false)
        ))
    }
}

#Preview("Generate · Saved preferences · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .preferences(FuelPreviewData.preferences, isStale: true)
        ))
    }
}

#Preview("Generate · Saved preferences · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .preferences(FuelPreviewData.preferences, isStale: true)
        ))
    }
}

#Preview("Generate · Generating · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .generating(FuelPreviewData.preferences)
        ))
    }
}

#Preview("Generate · Generating · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .generating(FuelPreviewData.preferences)
        ))
    }
}

#Preview("Generate · Review · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.review(FuelPreviewData.review)))
    }
}

#Preview("Generate · Review · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.review(FuelPreviewData.review)))
    }
}

#Preview("Generate · Review · Largest text") {
    FuelPreviewHost(.largestText) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.review(FuelPreviewData.review)))
    }
}

#Preview("Generate · Accepting · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .submitting(.accept, FuelPreviewData.review)
        ))
    }
}

#Preview("Generate · Accepting · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .submitting(.accept, FuelPreviewData.review)
        ))
    }
}

#Preview("Generate · Rejecting · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .submitting(.reject, FuelPreviewData.review)
        ))
    }
}

#Preview("Generate · Rejecting · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .submitting(.reject, FuelPreviewData.review)
        ))
    }
}

#Preview("Generate · Accept failed · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .submissionFailed(.accept, FuelPreviewData.review, .offline)
        ))
    }
}

#Preview("Generate · Accept failed · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .submissionFailed(.accept, FuelPreviewData.review, .offline)
        ))
    }
}

#Preview("Generate · Reject failed · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .submissionFailed(.reject, FuelPreviewData.review, .api("The proposal could not be rejected."))
        ))
    }
}

#Preview("Generate · Reject failed · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .submissionFailed(.reject, FuelPreviewData.review, .api("The proposal could not be rejected."))
        ))
    }
}

#Preview("Generate · Accepted · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.accepted(FuelPreviewData.plan)))
    }
}

#Preview("Generate · Accepted · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.accepted(FuelPreviewData.plan)))
    }
}

#Preview("Generate · Rejected · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.rejected))
    }
}

#Preview("Generate · Rejected · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.rejected))
    }
}

#Preview("Generate · Empty · Light") {
    FuelPreviewHost(.light) { FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.empty)) }
}

#Preview("Generate · Empty · Dark") {
    FuelPreviewHost(.dark) { FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.empty)) }
}

#Preview("Generate · Offline · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.error(.offline)))
    }
}

#Preview("Generate · Offline · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.error(.offline)))
    }
}

#Preview("Generate · Error · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .error(.api("The meal plan could not be generated right now."))
        ))
    }
}

#Preview("Generate · AI unavailable · Light") {
    FuelPreviewHost(.light) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.error(.unavailable)))
    }
}

#Preview("Generate · AI unavailable · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.error(.unavailable)))
    }
}

#Preview("Generate · AI unavailable · Largest text") {
    FuelPreviewHost(.largestText) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(.error(.unavailable)))
    }
}

#Preview("Generate · Error · Dark") {
    FuelPreviewHost(.dark) {
        FuelGenerateWeekSheet(model: FuelPreviewData.generateWeek(
            .error(.api("The meal plan could not be generated right now."))
        ))
    }
}
