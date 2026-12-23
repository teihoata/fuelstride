import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Asks for the Apple Health export sheet, with a file already chosen when the person picked a zip
/// in the file import.
struct HealthImportRequest: Identifiable {
    let id = UUID()
    var file: URL?
}

extension View {
    /// Presents the Apple Health export import.
    func healthImportSheet(_ request: Binding<HealthImportRequest?>) -> some View {
        sheet(item: request) { item in
            HealthImportSheet(file: item.file) { request.wrappedValue = nil }
        }
    }
}

/// Runs one import: chooses the file and shows each step.
struct HealthImportSheet: View {
    private let file: URL?
    private let onClose: () -> Void

    @State private var model: HealthImportViewModel
    @State private var isShowingFileImporter = false

    init(file: URL?, onClose: @escaping () -> Void) {
        self.file = file
        self.onClose = onClose
        _model = State(
            initialValue: HealthImportViewModel(
                api: AppServices.apiClient(baseURL: APIConfiguration.baseURL(in: .main))
            )
        )
    }

    var body: some View {
        HealthImportContent(
            phase: model.phase,
            period: $model.period,
            actions: HealthImportActions(
                chooseFile: { isShowingFileImporter = true },
                start: { model.start() },
                retry: { model.retry() },
                cancel: { model.cancel() },
                startAgain: { model.reset() },
                close: onClose
            )
        )
        .fileImporter(isPresented: $isShowingFileImporter, allowedContentTypes: [.data]) { result in
            switch result {
            case .success(let url): model.choose(url)
            case .failure: model.fileChoiceFailed()
            }
        }
        .interactiveDismissDisabled(model.phase.isWorking)
        .onAppear {
            if let file, model.phase == .instructions {
                model.choose(file)
            }
        }
        // The import runs in the foreground, so the screen mustn't lock while it does.
        .onChange(of: model.phase.isWorking) { _, isWorking in
            UIApplication.shared.isIdleTimerDisabled = isWorking
        }
        .onDisappear {
            UIApplication.shared.isIdleTimerDisabled = false
            model.reset()
        }
    }
}

struct HealthImportActions {
    var chooseFile: () -> Void = {}
    var start: () -> Void = {}
    var retry: () -> Void = {}
    var cancel: () -> Void = {}
    var startAgain: () -> Void = {}
    var close: () -> Void = {}
}

/// The sheet's contents for one step, with no model, so every step can be rendered.
struct HealthImportContent: View {
    let phase: HealthImportPhase
    @Binding var period: HealthExportPeriod
    let actions: HealthImportActions

    var body: some View {
        // Closing is off while working; the button keeps its place so the header doesn't jump.
        Sheet("Apple Health export", onClose: actions.close, isCloseHidden: phase.isWorking) {
            switch phase {
            case .instructions:
                instructions
            case .choosingPeriod:
                periodChoice
            case .reading(let share):
                working(
                    "Reading your export",
                    share: share,
                    detail: "\(Int(share * 100))% read. Nothing has been sent yet."
                )
            case .sending(let sent, let total):
                working(
                    "Adding your data",
                    share: total > 0 ? Double(sent) / Double(total) : 0,
                    detail: "\(sent) of \(total) parts sent."
                )
            case .stopped(let reason, let sent, let total):
                stopped(reason, sent: sent, total: total)
            case .finished(let summary):
                finished(summary)
            case .nothingFound(let period):
                outcome(
                    "Nothing to add",
                    message: nothingFoundMessage(period),
                    button: "Choose again",
                    action: actions.startAgain
                )
            case .wrongFile(let message):
                outcome("Wrong file", message: message, button: "Choose another file", action: actions.chooseFile)
            case .cancelled(let sent, _):
                outcome(
                    "Import cancelled",
                    message: sent > 0
                        ? "Some of your data was added. Import the same file again to add the rest. "
                            + "Nothing will be doubled."
                        : "Nothing was added.",
                    button: "Start again",
                    action: actions.startAgain
                )
            }
        }
    }

    private var instructions: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            Statement("Bring your history.")
            body("Make the file in Apple's Health app, then choose it here.")
            step(1, "In the Health app, tap your picture at the top.")
            step(2, "Tap Export All Health Data, and save export.zip to Files.")
            step(3, "Come back here and choose that file.")
            note("The file is read on this iPhone and is never uploaded. Only workouts, sleep, steps, "
                + "active and resting energy, heart rate, resting heart rate, HRV, VO2 max, weight and "
                + "body fat from it are sent to your account.")
            Button("Choose export.zip", variant: .filled, fillsWidth: true, action: actions.chooseFile)
        }
    }

    private var periodChoice: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Statement("How far back?")
            body("Steps, energy and heart rate are added as hourly figures.")
            ForEach(HealthExportPeriod.allCases, id: \.self) { option in
                periodOption(option)
            }
            if period == .everything {
                note("Several years can take 10 minutes or more.")
            }
            Button("Start import", variant: .filled, fillsWidth: true, action: actions.start)
                .padding(.top, GeneratedTokens.Spacing.md)
        }
    }

    /// A choice, not an action: only "Start import" is filled.
    private func periodOption(_ option: HealthExportPeriod) -> some View {
        let isChosen = option == period
        return Button(
            variant: isChosen ? .tonal : .outlined,
            fillsWidth: true,
            action: { period = option },
            label: {
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    if isChosen {
                        Icon(.check, size: 16)
                            .accessibilityHidden(true)
                    }
                    SwiftUI.Text(option.title)
                }
            }
        )
        .accessibilityAddTraits(isChosen ? .isSelected : [])
    }

    private func working(_ title: String, share: Double, detail: String) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            Statement(title)
            HealthImportProgressBar(share: share, label: title)
            body(detail)
            note("Keep Fuelstride open until this finishes.")
            Button("Cancel", variant: .outlined, fillsWidth: true, action: actions.cancel)
        }
    }

    private func stopped(_ reason: HealthImportUpload.Stop, sent: Int, total: Int) -> some View {
        let isOffline = reason == .offline
        return VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            Statement(isOffline ? "You're offline." : "Sending stopped.")
            HealthImportProgressBar(share: total > 0 ? Double(sent) / Double(total) : 0, label: "Sent so far")
            body("\(sent) of \(total) parts sent. "
                + (isOffline
                    ? "Connect to the internet, then carry on from here."
                    : "The server couldn't take the rest just now."))
            Button("Carry on", variant: .filled, fillsWidth: true, action: actions.retry)
            Button("Cancel", variant: .outlined, fillsWidth: true, action: actions.cancel)
        }
    }

    private func finished(_ summary: HealthImportSummary) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            Statement("All in.")
            count(summary.workouts, "Workouts")
            count(summary.nights, "Nights of sleep")
            count(summary.measurements, "Measurements")
            if let range = summary.dateRange {
                body("From \(range).")
            }
            note("Importing the same file again, or a newer one, won't double anything it has already added.")
            Button("Done", variant: .filled, fillsWidth: true, action: actions.close)
        }
    }

    private func outcome(
        _ title: String,
        message: String,
        button: String,
        action: @escaping () -> Void
    ) -> some View {
        EmptyState(title: title, message: message, actionTitle: button, shape: .arc, action: action)
    }

    private func nothingFoundMessage(_ period: HealthExportPeriod) -> String {
        period == .everything
            ? "That export has nothing in it that Fuelstride reads."
            : "That export has nothing from the \(period.title.lowercased()). Choose a longer period."
    }

    private func count(_ value: Int, _ title: String) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            // A number never breaks across lines; at large text sizes it shrinks to fit instead.
            Text(value.formatted(), role: .heroSmall, lineLimit: 1, minimumScaleFactor: 0.4)
            Text(title, role: .eyebrow, colorRole: .onSurfaceVariant)
        }
        .accessibilityElement(children: .combine)
    }

    private func step(_ number: Int, _ text: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.md) {
            Text("\(number)", role: .titleLarge, colorRole: .primary)
            Text(text, role: .titleSmall)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }

    private func body(_ text: String) -> some View {
        Text(text, role: .bodyLarge)
            .fixedSize(horizontal: false, vertical: true)
    }

    private func note(_ text: String) -> some View {
        Text(text, role: .bodySmall, colorRole: .onSurfaceVariant)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// A thick bar. Drawn here rather than with `ProgressView`, which rendered images can't show.
private struct HealthImportProgressBar: View {
    let share: Double
    let label: String

    @Environment(\.scheme) private var scheme

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(scheme.color(.surfaceContainerHigh))
                Capsule()
                    .fill(scheme.color(.primary))
                    .frame(width: max(20, proxy.size.width * min(1, max(0, share))))
            }
        }
        .frame(height: 20)
        .accessibilityElement()
        .accessibilityLabel(label)
        .accessibilityValue("\(Int(share * 100)) percent")
    }
}

/// The card that offers the export import beside the file import.
struct HealthImportCard: View {
    let onImport: () -> Void

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Apple Health export", role: .titleMedium)
                Text(
                    "Free, and works when Apple Health can't connect. In the Health app, tap your picture, "
                        + "then Export All Health Data, and choose the export.zip here.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
                .fixedSize(horizontal: false, vertical: true)
                Button("Import Health export", variant: .tonal, fillsWidth: true, action: onImport)
            }
        }
    }
}
