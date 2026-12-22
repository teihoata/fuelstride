import FuelstrideDesign
import SwiftUI

struct MetricTileSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            MetricTile(
                "Readiness",
                value: "72",
                unit: "of 100",
                caption: "Steady after a good night's sleep",
                systemImage: .recovery,
                colorRole: .primary
            )
            MetricTile(
                "Active energy",
                value: "3,240",
                unit: "kJ",
                caption: "Today so far",
                systemImage: .energy,
                colorRole: .tertiary
            )
        }
    }
}

struct RingSample: View {
    var body: some View {
        Ring(progress: 0.72, label: "Readiness", centerText: "72%", size: 120, lineWidth: 14)
    }
}

struct TrendChartSample: View {
    private let points = [
        TrendPoint(label: "Mon", value: 8400),
        TrendPoint(label: "Tue", value: 9200),
        TrendPoint(label: "Wed", value: 10500),
        TrendPoint(label: "Thu", value: 9800),
        TrendPoint(label: "Fri", value: 11200),
        TrendPoint(label: "Sat", value: 10100),
        TrendPoint(label: "Sun", value: 9300)
    ]

    var body: some View {
        TrendChart("Active energy", points: points, unit: "kJ")
    }
}

struct TrendChartEmptySample: View {
    var body: some View {
        TrendChart("Active energy", points: [], unit: "kJ")
    }
}

struct ZoneBarSample: View {
    var body: some View {
        ZoneBar([300, 720, 1080, 600, 180], title: "Heart rate zones")
    }
}

struct ZoneBarEmptySample: View {
    var body: some View {
        ZoneBar([0, 0, 0, 0, 0], title: "Heart rate zones")
    }
}

struct MacroBarSample: View {
    var body: some View {
        MacroBar(proteinG: 120, carbsG: 240, fatG: 70)
    }
}

struct WeekStripSample: View {
    @State private var selectedID = "thu"
    private let days = [
        WeekDay(id: "mon", weekday: "Mon", dayNumber: 15, marker: .done, plannedEnergy: .stride),
        WeekDay(id: "tue", weekday: "Tue", dayNumber: 16, marker: .rest),
        WeekDay(id: "wed", weekday: "Wed", dayNumber: 17, marker: .planned, plannedEnergy: .stride),
        WeekDay(id: "thu", weekday: "Thu", dayNumber: 18, isToday: true, marker: .planned, plannedEnergy: .stride),
        WeekDay(id: "fri", weekday: "Fri", dayNumber: 19, marker: .skipped, plannedEnergy: .fuel),
        WeekDay(id: "sat", weekday: "Sat", dayNumber: 20, marker: .planned, plannedEnergy: .fuel),
        WeekDay(id: "sun", weekday: "Sun", dayNumber: 21, marker: .rest, plannedEnergy: .dusk)
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            WeekStrip(days: days, selectedID: selectedID) { selectedID = $0 }
            WeekStrip(days: days, selectedID: selectedID) { selectedID = $0 }
                .energy(.fuel)
            WeekStrip(days: days, selectedID: selectedID) { selectedID = $0 }
                .padding(.vertical, GeneratedTokens.Spacing.sm)
                .background { EnergyField(.fuel, staticFrame: true) }
                .onFieldContent()
                .energy(.fuel)
            Text("Selected day: \(selectedID)", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}
