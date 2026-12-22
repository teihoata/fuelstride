import FuelstrideDesign
import SwiftUI

struct EnergyFieldSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            ForEach(Energy.allCases, id: \.rawValue) { energy in
                VStack(alignment: .leading, spacing: 2) {
                    Text(energy.label, role: .eyebrow)
                    let day = energy == .dusk ? DayKind.rest : (energy == .fuel ? .hard : .easy)
                    Statement(Statements.day(day))
                        .lineLimit(2)
                }
                .padding(GeneratedTokens.Spacing.lg)
                .frame(maxWidth: .infinity, minHeight: 132, alignment: .bottomLeading)
                .fixedSize(horizontal: false, vertical: true)
                .background { EnergyField(energy, showsScrim: true) }
                .clipShape(ShapeScale.lg.roundedRectangle)
                .onFieldContent()
            }
        }
    }
}

struct HeroNumberSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xl) {
            HeroNumber(eyebrow: "Readiness", value: 86, unit: "of 100", role: .hero)
            HeroNumber(
                eyebrow: "Target",
                value: 12_480,
                format: { DesignFormat.grouped($0) },
                unit: "kJ",
                role: .heroSmall
            )
            HeroNumber(eyebrow: "Readiness", value: 86, unit: "of 100", role: .hero)
                .padding(GeneratedTokens.Spacing.lg)
                .frame(maxWidth: .infinity, minHeight: 190, alignment: .bottomLeading)
                .fixedSize(horizontal: false, vertical: true)
                .background { EnergyField(.stride, showsScrim: true) }
                .clipShape(ShapeScale.lg.roundedRectangle)
                .onFieldContent()
        }
    }
}

struct StatementSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            Statement("Easy day. Keep it easy.")
            Statement("Hard day. Eat for it.")
            Statement("Rest. You earned it.")
            Statement("Long run tomorrow. Carbs tonight.")
                .padding(GeneratedTokens.Spacing.lg)
                .frame(maxWidth: .infinity, minHeight: 190, alignment: .bottomLeading)
                .fixedSize(horizontal: false, vertical: true)
                .background { EnergyField(.dusk, showsScrim: true) }
                .clipShape(ShapeScale.lg.roundedRectangle)
                .onFieldContent()
        }
    }
}

struct ArcGaugeSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            HStack(spacing: GeneratedTokens.Spacing.md) {
                ArcGauge(progress: 0, value: 0, label: "Readiness", size: 150)
                ArcGauge(progress: 0.45, value: 45, label: "Readiness", size: 150)
            }
            ArcGauge(progress: 0.86, value: 86, label: "Readiness", unit: "of 100", size: 230)
            ArcGauge(
                progress: 0.86,
                value: 86,
                label: "Readiness",
                unit: "of 100",
                onField: true,
                size: 220
            )
            .frame(maxWidth: .infinity, minHeight: 300)
            .fixedSize(horizontal: false, vertical: true)
            .background { EnergyField(.stride, showsScrim: true) }
            .clipShape(ShapeScale.lg.roundedRectangle)
        }
    }
}

struct ScallopBadgeSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            HStack(spacing: GeneratedTokens.Spacing.md) {
                ScallopBadge(text: "86", isFilled: false, energy: .stride, accessibilityLabel: "Readiness")
                ScallopBadge(text: "86", isFilled: true, energy: .stride, accessibilityLabel: "Readiness")
                ScallopBadge(symbol: .check, isFilled: false, energy: .fuel, accessibilityLabel: "Done")
                ScallopBadge(symbol: .check, isFilled: true, energy: .fuel, accessibilityLabel: "Done")
                ScallopBadge(text: "7", isFilled: true, energy: .dusk, accessibilityLabel: "Sleep")
            }
            HStack(spacing: GeneratedTokens.Spacing.md) {
                ScallopBadge(text: "1", isFilled: false, energy: .stride, size: 72, accessibilityLabel: "Day 1")
                ScallopBadge(text: "2", isFilled: true, energy: .dusk, size: 72, accessibilityLabel: "Day 2")
            }
        }
    }
}

struct EnergyTileSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
                EnergyTile(
                    "Train",
                    value: "40",
                    unit: "min",
                    line: "Easy run · Zone 2",
                    actionTitle: "Done",
                    energy: .stride
                ) {}
                .frame(width: 152)
                EnergyTile(
                    "Fuel",
                    value: "11,200",
                    unit: "kJ",
                    line: "Next: lunch at 12:30",
                    actionTitle: "Open",
                    energy: .fuel
                ) {}
                .frame(width: 152)
            }
            EnergyTile(
                "Train",
                value: "52",
                unit: "min",
                line: "Completed: Run · 10.00 km",
                actionTitle: "Open",
                energy: .stride,
                footnote: "Garmin Connect · Forerunner 265",
                isDone: true
            ) {}
            .frame(width: 180)
            EnergyTile(
                "Shop",
                value: "14",
                unit: "left",
                line: "About $86.40",
                actionTitle: "Open",
                style: .paper
            ) {}
            .frame(width: 152)
        }
    }
}

struct SignedTileSample: View {
    var body: some View {
        HStack(spacing: GeneratedTokens.Spacing.sm) {
            SignedTile("HRV", value: "+15", detail: "62 ms", energy: .stride, accessibilityLabel: "HRV")
            SignedTile("Rest HR", value: "+10", detail: "48 bpm", energy: .stride, accessibilityLabel: "Rest HR")
            SignedTile("Sleep", value: "+8", detail: "8h", energy: .dusk, accessibilityLabel: "Sleep")
            SignedTile("Load", value: "-5", detail: "85", energy: .fuel, accessibilityLabel: "Load")
        }
    }
}

struct AvatarButtonSample: View {
    var body: some View {
        HStack(spacing: GeneratedTokens.Spacing.md) {
            AvatarButton(initials: "AT") {}
            AvatarButton(initials: nil) {}
        }
        .padding(GeneratedTokens.Spacing.lg)
        .frame(maxWidth: .infinity)
        .background { EnergyField(.stride) }
        .clipShape(ShapeScale.lg.roundedRectangle)
    }
}

struct LoadSkylineSample: View {
    @State private var selectedID = "tue"
    private let days = [
        LoadDay(id: "mon", label: "M", load: 55, isFuture: false),
        LoadDay(id: "tue", label: "T", load: 92, isToday: true),
        LoadDay(id: "wed", label: "W", load: 0, isRest: true, isFuture: true),
        LoadDay(id: "thu", label: "T", load: 40, isFuture: true),
        LoadDay(id: "fri", label: "F", load: 70, isFuture: true),
        LoadDay(id: "sat", label: "S", load: 100, isFuture: true),
        LoadDay(id: "sun", label: "S", load: 30, isFuture: true)
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            LoadSkyline(days: days, selectedID: selectedID, maxHeight: 140) { selectedID = $0 }
                .padding(GeneratedTokens.Spacing.lg)
                .frame(maxWidth: .infinity, minHeight: 240, alignment: .bottom)
                .fixedSize(horizontal: false, vertical: true)
                .background { EnergyField(.stride, showsScrim: true) }
                .clipShape(ShapeScale.lg.roundedRectangle)
                .onFieldContent()
            Text("Selected day: \(selectedID)", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}

struct PlateRingSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            PlateRing(
                proteinG: 165,
                carbsG: 420,
                fatG: 95,
                kilojoules: 12_480
            )
            HStack(spacing: GeneratedTokens.Spacing.lg) {
                PlateRing(proteinG: 120, carbsG: 0, fatG: 0, kilojoules: 8_500, size: 160)
                PlateRing(proteinG: 0, carbsG: 0, fatG: 0, kilojoules: 0, size: 160)
            }
            PlateRing(
                proteinG: 165,
                carbsG: 420,
                fatG: 95,
                kilojoules: 2_983,
                eyebrow: "Target",
                unit: "kcal",
                size: 288,
                thickness: 28
            )
            .frame(maxWidth: .infinity)
            .padding(.vertical, GeneratedTokens.Spacing.md)
            .background { EnergyField(.fuel, staticFrame: true) }
            .onFieldContent()
        }
    }
}

struct RecipeCoverSample: View {
    private let recipes: [(id: String, ingredients: [RecipeCoverIngredient])] = [
        ("porridge-with-berries", [
            RecipeCoverIngredient(aisle: .dairyEggs, grams: 250),
            RecipeCoverIngredient(aisle: .produce, grams: 120),
            RecipeCoverIngredient(aisle: .pantry, grams: 80)
        ]),
        ("chicken-kumara-bowl", [
            RecipeCoverIngredient(aisle: .produce, grams: 400),
            RecipeCoverIngredient(aisle: .meatSeafood, grams: 300),
            RecipeCoverIngredient(aisle: .pantry, grams: 150)
        ]),
        ("overnight-oats", [
            RecipeCoverIngredient(aisle: .dairyEggs, grams: 200),
            RecipeCoverIngredient(aisle: .pantry, grams: 120),
            RecipeCoverIngredient(aisle: .frozen, grams: 100)
        ]),
        ("tofu-stir-fry", [
            RecipeCoverIngredient(aisle: .chilled, grams: 250),
            RecipeCoverIngredient(aisle: .produce, grams: 200),
            RecipeCoverIngredient(aisle: .pantry, grams: 60)
        ]),
        ("toast", [
            RecipeCoverIngredient(aisle: .bakery, grams: 90)
        ])
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            ForEach(recipes.indices, id: \.self) { index in
                let recipe = recipes[index]
                HStack(spacing: GeneratedTokens.Spacing.md) {
                    RecipeCover(recipeID: recipe.id, ingredients: recipe.ingredients)
                        .frame(width: 96, height: 96)
                        .clipShape(ShapeScale.lg.roundedRectangle)
                    Text(recipe.id, role: .titleMedium)
                }
            }
        }
    }
}

struct TabGlyphSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            ForEach(GeneratedTokens.GlyphID.allCases, id: \.rawValue) { glyph in
                let item = GeneratedTokens.Glyph(id: glyph)
                HStack(spacing: GeneratedTokens.Spacing.xl) {
                    TabGlyph(glyph: item, isFilled: false, size: 32)
                    TabGlyph(glyph: item, isFilled: true, size: 32)
                    Text(item.label, role: .labelLarge)
                }
            }
        }
    }
}

struct HeroCardSample: View {
    var body: some View {
        HeroCard {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Tuesday · Threshold", role: .eyebrow, colorRole: .tertiary)
                Text("Tempo intervals", role: .titleLarge)
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.xs) {
                        duration
                        Spacer(minLength: GeneratedTokens.Spacing.sm)
                        Text("4:35 /km", role: .titleMedium, monospacedDigits: true)
                    }
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                        duration
                        Text("4:35 /km", role: .titleMedium, monospacedDigits: true)
                    }
                }
                Text("4 × 8 min at threshold, 2 min easy between.", role: .bodyMedium, colorRole: .onSurfaceVariant)
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    Button("Done", variant: .filled) {}
                    Button("Skip", variant: .tonal) {}
                }
            }
        }
    }

    private var duration: some View {
        HeroNumber(value: 52, unit: "min", role: .heroSmall)
    }
}

struct RollingNumberSample: View {
    @State private var value = 72.0

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            RollingNumber(value: value, role: .hero)
            RollingNumber(value: value * 100, format: { DesignFormat.grouped($0) }, role: .heroSmall)
            Button("Add 14") { value += 14 }
            Button("Reset") { value = 72 }
        }
    }
}

struct HeroScreenSample: View {
    var body: some View {
        HeroScreen(.stride) {
            Text("Week 3 of 12", role: .eyebrow)
            Statement("Week 3. Build.")
                .padding(.bottom, GeneratedTokens.Spacing.xl)
        } content: {
            Card {
                Text("Content below the hero.", role: .bodyMedium)
            }
        }
        .frame(height: 420)
    }
}

struct ScallopControlsSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            SectionEyebrow("Scallop controls")
            ScallopProgress(current: 3, total: 7, label: "Progress")
            ScallopPicker("Days per week", value: .constant(4), in: 1...7)
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                SeedSwatch("Brand", seed: .brand, isSelected: true) {}
                SeedSwatch("Ocean", seed: .ocean, isSelected: false) {}
                SeedSwatch("Violet", seed: .violet, isSelected: false) {}
            }
        }
    }
}
