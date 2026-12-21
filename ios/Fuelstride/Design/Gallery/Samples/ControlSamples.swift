import Foundation
import FuelstrideDesign
import SwiftUI

struct TextFieldSample: View {
    @State private var text = "Porridge with berries"

    var body: some View {
        TextField("Meal name", text: $text, prompt: "e.g. Porridge", systemImage: .edit)
    }
}

struct SwitchSample: View {
    @State private var isOn = true

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Switch("Use kilojoules", isOn: $isOn)
            Text(isOn ? "Energy shows in kJ" : "Energy shows in kcal", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}

struct SliderSample: View {
    @State private var minutes = 45.0

    var body: some View {
        Slider("Weeknight minutes", value: $minutes, in: 15...90, step: 5)
    }
}

struct SegmentedControlSample: View {
    @State private var dayType = "Easy"
    private let options = ["Rest", "Easy", "Hard", "Long"]

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            SegmentedControl(options: options, selection: $dayType, accessibilityLabel: "Day type") {
                $0
            }
            Text("Day type: \(dayType)", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}

struct PickerSample: View {
    @State private var seed = "Brand"
    private let options = ["Brand", "Ember", "Ocean", "Violet", "Rose", "Gold"]

    var body: some View {
        Picker("Seed colour", selection: $seed, options: options) {
            $0
        }
    }
}

struct DatePickerSample: View {
    @State private var date = Date(timeIntervalSince1970: 1_797_840_000)

    var body: some View {
        DatePicker("Start date", selection: $date)
    }
}

struct StepperSample: View {
    @State private var servings = 3

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Stepper("Servings", value: $servings, in: 1...8)
            Text("\(servings) servings", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}
