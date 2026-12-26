import FuelstrideDesign
import SwiftUI

/// Where the review lives once it has left Today: above Train's trends.
struct WeeklyReviewRow: View {
    @State private var isShowingReview = false

    var body: some View {
        ListGroup {
            ListRow(
                "Your week",
                subtitle: "Last week and the ones before",
                systemImage: .calendar,
                showsChevron: true,
                showsDivider: false,
                iconEnergy: .stride
            ) {
                isShowingReview = true
            }
        }
        .navigationDestination(isPresented: $isShowingReview) { WeeklyReviewView() }
    }
}
