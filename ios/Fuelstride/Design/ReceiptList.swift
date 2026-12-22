import FuelstrideDesign
import SwiftUI

/// The paper a receipt is printed on: perforated top and bottom edges, a hairline in light.
struct ReceiptPaper<Content: View>: View {
    private let content: Content

    @Environment(\.scheme) private var scheme

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 18)
        .padding(.vertical, 22)
        .background(scheme.paperSurface, in: PerforatedPaperShape())
        .overlay {
            if !scheme.isDark {
                PerforatedPaperShape()
                    .stroke(scheme.paperRule, lineWidth: 1)
                    .allowsHitTesting(false)
            }
        }
        .foregroundStyle(scheme.paperOnSurface)
        .accessibilityElement(children: .contain)
    }
}

/// Blank lines on paper while a receipt loads or is being read.
struct ReceiptSkeleton: View {
    private let label: String
    private let rows: Int

    @Environment(\.scheme) private var scheme

    init(_ label: String, rows: Int = 6) {
        self.label = label
        self.rows = rows
    }

    var body: some View {
        ReceiptPaper {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
                bar(width: 96, height: 20)
                ForEach(0..<rows, id: \.self) { index in
                    HStack(spacing: GeneratedTokens.Spacing.md) {
                        bar(width: 22, height: 22)
                        bar(width: index.isMultiple(of: 2) ? 150 : 110, height: 14)
                        Spacer(minLength: GeneratedTokens.Spacing.sm)
                        bar(width: 48, height: 14)
                    }
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }

    private func bar(width: CGFloat, height: CGFloat) -> some View {
        ShapeScale.xs.roundedRectangle
            .fill(scheme.paperRule.opacity(0.6))
            .frame(width: width, height: height)
    }
}

/// A heading or a line, in one flat list so that a line keeps its identity when it changes section.
private struct ReceiptListEntry: Identifiable {
    enum Content {
        case heading(ReceiptSection)
        case line(ReceiptLine)
    }

    let id: String
    let content: Content
}

/// The shopping list as a till receipt: a paper-toned card with perforated top and bottom edges,
/// aisle tabs in aisle colours, dotted leaders and tabular figures. A line that changes section
/// keeps its identity, so it slides there.
struct ReceiptList<Footer: View>: View {
    private let headerLeading: String?
    private let headerTrailing: String?
    private let sections: [ReceiptSection]
    private let showsCheckboxes: Bool
    private let actions: (String) -> [ReceiptAction]
    private let onToggle: ((String) -> Void)?
    private let footer: Footer

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(
        headerLeading: String? = nil,
        headerTrailing: String? = nil,
        sections: [ReceiptSection],
        showsCheckboxes: Bool = true,
        onToggle: ((String) -> Void)? = nil,
        actions: @escaping (String) -> [ReceiptAction] = { _ in [] },
        @ViewBuilder footer: () -> Footer
    ) {
        self.headerLeading = headerLeading
        self.headerTrailing = headerTrailing
        self.sections = sections
        self.showsCheckboxes = showsCheckboxes
        self.actions = actions
        self.onToggle = onToggle
        self.footer = footer()
    }

    var body: some View {
        ReceiptPaper {
            if headerLeading != nil || headerTrailing != nil {
                header
                    .padding(.bottom, GeneratedTokens.Spacing.sm)
            }
            ForEach(entries) { entry in
                switch entry.content {
                case .heading(let section):
                    sectionHeading(section)
                case .line(let line):
                    ReceiptRow(
                        line: line,
                        showsCheckbox: showsCheckboxes,
                        actions: actions(line.id),
                        onTap: onToggle.map { toggle in { toggle(line.id) } }
                    )
                }
            }
            footer
        }
        .animation(
            reduceMotion ? DesignMotion.crossfade : DesignMotion.spring(.spatialBouncy),
            value: entries.map(\.id)
        )
        .fuelstrideSensoryFeedback(.success, trigger: allTicked) { oldValue, newValue in
            onToggle != nil && !oldValue && newValue
        }
    }

    private var entries: [ReceiptListEntry] {
        sections.flatMap { section in
            [ReceiptListEntry(id: "heading-\(section.id)", content: .heading(section))]
                + section.lines.map { ReceiptListEntry(id: "line-\($0.id)", content: .line($0)) }
        }
    }

    private var header: some View {
        ViewThatFits(in: .horizontal) {
            HStack {
                headerLeadingText
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                headerTrailingText
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                headerLeadingText
                headerTrailingText
            }
        }
    }

    @ViewBuilder
    private var headerLeadingText: some View {
        if let headerLeading {
            Text(headerLeading, role: .eyebrow, colorRole: nil)
                .foregroundStyle(scheme.paperOnSurface)
        }
    }

    @ViewBuilder
    private var headerTrailingText: some View {
        if let headerTrailing {
            Text(headerTrailing, role: .eyebrow, colorRole: nil)
                .foregroundStyle(scheme.paperVariant)
        }
    }

    @ViewBuilder
    private func sectionHeading(_ section: ReceiptSection) -> some View {
        Group {
            if let aisle = section.aisle {
                AisleTab(section.title, aisle: aisle)
            } else if let energy = section.energy {
                AisleTab(section.title, energy: energy)
            } else {
                Text(section.title, role: .eyebrow, colorRole: nil)
                    .foregroundStyle(scheme.paperVariant)
                    .accessibilityAddTraits(.isHeader)
            }
        }
        .padding(.top, GeneratedTokens.Spacing.md)
        .padding(.bottom, GeneratedTokens.Spacing.xs)
    }

    private var allTicked: Bool {
        let lines = sections.flatMap(\.lines)
        return !lines.isEmpty && lines.allSatisfy(\.isTicked)
    }
}

extension ReceiptList where Footer == EmptyView {
    init(
        headerLeading: String? = nil,
        headerTrailing: String? = nil,
        sections: [ReceiptSection],
        showsCheckboxes: Bool = true,
        onToggle: ((String) -> Void)? = nil,
        actions: @escaping (String) -> [ReceiptAction] = { _ in [] }
    ) {
        self.init(
            headerLeading: headerLeading,
            headerTrailing: headerTrailing,
            sections: sections,
            showsCheckboxes: showsCheckboxes,
            onToggle: onToggle,
            actions: actions
        ) {
            EmptyView()
        }
    }
}
