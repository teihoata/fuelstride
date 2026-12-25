import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The one obvious thing on Today after a workout (`docs/DESIGN_LANGUAGE.md` §9.1): what to eat and
/// drink, by when, and what is planned that covers it. Solid Fuel over the Stride hero.
struct TodayRefuelCard: View {
    let card: RefuelCard
    let onEaten: () -> Void
    let onOpenTab: (AppTab) -> Void

    @Environment(\.scheme) private var scheme

    private var ink: Color {
        scheme.onContainerColor(.fuel)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            if let amounts = card.amounts {
                numbers(amounts)
            } else {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                    line(card.eyebrow, .eyebrow)
                    line("Your next meal covers it", .headlineMedium)
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                if let meal = card.mealLine {
                    line(meal, .titleMedium)
                }
                line(card.reason, .bodyMedium)
                if let weight = card.weightLine {
                    line(weight, .bodyMedium)
                }
            }
            ViewThatFits(in: .horizontal) {
                HStack(spacing: GeneratedTokens.Spacing.sm) { actions }
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) { actions }
            }
        }
        .padding(GeneratedTokens.Spacing.cardPadding)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(scheme.containerColor(.fuel), in: heroCardShape)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("today-refuel")
    }

    /// Carbs as the big number with protein and fluid beside it, or below when there is no room.
    private func numbers(_ amounts: RefuelCard.Amounts) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            line(card.eyebrow, .eyebrow)
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .lastTextBaseline, spacing: GeneratedTokens.Spacing.lg) {
                    carbs(amounts)
                    others(amounts)
                }
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    carbs(amounts)
                    others(amounts)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(card.spokenAmounts ?? "")
    }

    /// At the largest text sizes the number shrinks to the card's width.
    private func carbs(_ amounts: RefuelCard.Amounts) -> some View {
        HeroNumber(
            value: Double(amounts.carbsG),
            unit: "g carbs",
            role: .heroSmall,
            colorRole: .onTertiaryContainer
        )
    }

    private func others(_ amounts: RefuelCard.Amounts) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .lastTextBaseline, spacing: GeneratedTokens.Spacing.lg) {
                second("Protein", "\(amounts.proteinG) g")
                second("Fluid", amounts.fluid)
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                second("Protein", "\(amounts.proteinG) g")
                second("Fluid", amounts.fluid)
            }
        }
    }

    private func second(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            line(title, .eyebrow)
            line(value, .headlineSmall)
        }
        .fixedSize()
    }

    private func line(_ text: String, _ role: TextRole) -> some View {
        Text(text, role: role, colorRole: .onTertiaryContainer)
            .fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder
    private var actions: some View {
        SwiftUI.Button(action: onEaten) {
            Text("I've eaten", role: .labelLarge, colorRole: nil)
                .foregroundStyle(scheme.containerColor(.fuel))
                .padding(.horizontal, GeneratedTokens.Spacing.xl)
                .frame(minHeight: 48)
                .background(ink, in: ShapeScale.full.roundedRectangle)
        }
        .buttonStyle(PressedButtonStyle())
        switch card.step {
        case .openFuel: second("See meals", opens: .fuel)
        case .askCoach: second("Ask the coach", opens: .coach)
        }
    }

    private func second(_ title: String, opens tab: AppTab) -> some View {
        SwiftUI.Button {
            onOpenTab(tab)
        } label: {
            Text(title, role: .labelLarge, colorRole: nil)
                .foregroundStyle(ink)
                .padding(.horizontal, GeneratedTokens.Spacing.md)
                .frame(minWidth: 44, minHeight: 48)
                .contentShape(Rectangle())
        }
        .buttonStyle(PressedButtonStyle())
    }
}
