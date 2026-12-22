import SwiftUI

struct PrimitiveGallerySection: View {
    var body: some View {
        GallerySection("Primitives") {
            GalleryEntry("Screen") { ScreenSample() }
            GalleryEntry("HeroScreen") { HeroScreenSample() }
            GalleryEntry("GlassSurface") { GlassSurfaceSample() }
            GalleryEntry("Surface") { SurfaceSample() }
            GalleryEntry("Text") { TextSample() }
            GalleryEntry("Icon") { IconSample() }
            GalleryEntry("Divider") { DividerSample() }
            GalleryEntry("Skeleton") { SkeletonSample() }
        }
    }
}

struct ActionGallerySection: View {
    var body: some View {
        GallerySection("Actions") {
            GalleryEntry("Button") { ButtonSample() }
            GalleryEntry("IconButton") { IconButtonSample() }
            GalleryEntry("Fab") { FabSample() }
            GalleryEntry("ActionCluster") { ActionClusterSample() }
            GalleryEntry("Chip") { ChipSample() }
        }
    }
}

struct ControlGallerySection: View {
    var body: some View {
        GallerySection("Inputs") {
            GalleryEntry("TextField") { TextFieldSample() }
            GalleryEntry("Switch") { SwitchSample() }
            GalleryEntry("Slider") { SliderSample() }
            GalleryEntry("SegmentedControl") { SegmentedControlSample() }
            GalleryEntry("Picker") { PickerSample() }
            GalleryEntry("DatePicker") { DatePickerSample() }
            GalleryEntry("Stepper") { StepperSample() }
        }
    }
}

struct ContainerGallerySection: View {
    var body: some View {
        GallerySection("Containers") {
            GalleryEntry("Card") { CardSample() }
            GalleryEntry("ListGroup") { ListGroupSample() }
            GalleryEntry("ListRow") { ListRowSample() }
            GalleryEntry("Sheet") { SheetSample() }
            GalleryEntry("Banner") { BannerSample() }
            GalleryEntry("Toast") { ToastSample() }
            GalleryEntry("EmptyState") { EmptyStateSample() }
            GalleryEntry("ErrorState") { ErrorStateSample() }
        }
    }
}

struct DataGallerySection: View {
    var body: some View {
        GallerySection("Data") {
            GalleryEntry("MetricTile") { MetricTileSample() }
            GalleryEntry("Ring") { RingSample() }
            GalleryEntry("TrendChart") { TrendChartSample() }
            GalleryEntry("TrendChart · empty") { TrendChartEmptySample() }
            GalleryEntry("ZoneBar") { ZoneBarSample() }
            GalleryEntry("ZoneBar · empty") { ZoneBarEmptySample() }
            GalleryEntry("MacroBar") { MacroBarSample() }
            GalleryEntry("WeekStrip") { WeekStripSample() }
        }
    }
}

struct EnergyGallerySection: View {
    var body: some View {
        GallerySection("Energy and hero") {
            GalleryEntry("EnergyField") { EnergyFieldSample() }
            GalleryEntry("HeroNumber") { HeroNumberSample() }
            GalleryEntry("Statement") { StatementSample() }
            GalleryEntry("ArcGauge") { ArcGaugeSample() }
            GalleryEntry("ScallopBadge") { ScallopBadgeSample() }
            GalleryEntry("RollingNumber") { RollingNumberSample() }
            GalleryEntry("HeroCard") { HeroCardSample() }
            GalleryEntry("Scallop controls") { ScallopControlsSample() }
        }
    }
}

struct ShopCoachGallerySection: View {
    var body: some View {
        GallerySection("Meals, shop and coach") {
            GalleryEntry("EnergyTile") { EnergyTileSample() }
            GalleryEntry("SignedTile") { SignedTileSample() }
            GalleryEntry("AvatarButton") { AvatarButtonSample() }
            GalleryEntry("LoadSkyline") { LoadSkylineSample() }
            GalleryEntry("PlateRing") { PlateRingSample() }
            GalleryEntry("RecipeCover") { RecipeCoverSample() }
            GalleryEntry("ReceiptList") { ReceiptListSample() }
            GalleryEntry("ReceiptRow") { ReceiptRowSample() }
            GalleryEntry("TillTotal") { TillTotalSample() }
            GalleryEntry("FieldHero") { FieldHeroSample() }
            GalleryEntry("ReceiptSkeleton") { ReceiptSkeleton("Loading receipt", rows: 3) }
            GalleryEntry("Ticket") { TicketSample() }
            GalleryEntry("Bubble") { BubbleSample() }
            GalleryEntry("TabGlyph") { TabGlyphSample() }
        }
    }
}
