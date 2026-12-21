import SwiftUI

struct GalleryPreview: View {
    let mode: PreviewMode

    var body: some View {
        GalleryView()
            .fuelstrideScheme(mode.scheme)
            .dynamicTypeSize(mode.dynamicTypeSize)
    }
}

#Preview("Gallery · Light") { GalleryPreview(mode: .light) }
#Preview("Gallery · Dark") { GalleryPreview(mode: .dark) }
#Preview("Gallery · Largest text") { GalleryPreview(mode: .largestText) }

#Preview("Screen · Light") { ScreenPreview(mode: .light) }
#Preview("Screen · Dark") { ScreenPreview(mode: .dark) }
#Preview("Screen · Largest text") { ScreenPreview(mode: .largestText) }

#Preview("GlassSurface · Light") { PreviewFrame(.light) { GlassSurfaceSample() } }
#Preview("GlassSurface · Dark") { PreviewFrame(.dark) { GlassSurfaceSample() } }
#Preview("GlassSurface · Largest text") { PreviewFrame(.largestText) { GlassSurfaceSample() } }

#Preview("Surface · Light") { PreviewFrame(.light) { SurfaceSample() } }
#Preview("Surface · Dark") { PreviewFrame(.dark) { SurfaceSample() } }
#Preview("Surface · Largest text") { PreviewFrame(.largestText) { SurfaceSample() } }

#Preview("Text · Light") { PreviewFrame(.light) { TextSample() } }
#Preview("Text · Dark") { PreviewFrame(.dark) { TextSample() } }
#Preview("Text · Largest text") { PreviewFrame(.largestText) { TextSample() } }

#Preview("Icon · Light") { PreviewFrame(.light) { IconSample() } }
#Preview("Icon · Dark") { PreviewFrame(.dark) { IconSample() } }
#Preview("Icon · Largest text") { PreviewFrame(.largestText) { IconSample() } }

#Preview("Divider · Light") { PreviewFrame(.light) { DividerSample() } }
#Preview("Divider · Dark") { PreviewFrame(.dark) { DividerSample() } }
#Preview("Divider · Largest text") { PreviewFrame(.largestText) { DividerSample() } }

#Preview("Skeleton · Light") { PreviewFrame(.light) { SkeletonSample() } }
#Preview("Skeleton · Dark") { PreviewFrame(.dark) { SkeletonSample() } }
#Preview("Skeleton · Largest text") { PreviewFrame(.largestText) { SkeletonSample() } }

#Preview("Button · Light") { PreviewFrame(.light) { ButtonSample() } }
#Preview("Button · Dark") { PreviewFrame(.dark) { ButtonSample() } }
#Preview("Button · Largest text") { PreviewFrame(.largestText) { ButtonSample() } }

#Preview("IconButton · Light") { PreviewFrame(.light) { IconButtonSample() } }
#Preview("IconButton · Dark") { PreviewFrame(.dark) { IconButtonSample() } }
#Preview("IconButton · Largest text") { PreviewFrame(.largestText) { IconButtonSample() } }

#Preview("Fab · Light") { PreviewFrame(.light) { FabSample() } }
#Preview("Fab · Dark") { PreviewFrame(.dark) { FabSample() } }
#Preview("Fab · Largest text") { PreviewFrame(.largestText) { FabSample() } }

#Preview("ActionCluster · Light") { PreviewFrame(.light) { ActionClusterSample() } }
#Preview("ActionCluster · Dark") { PreviewFrame(.dark) { ActionClusterSample() } }
#Preview("ActionCluster · Largest text") { PreviewFrame(.largestText) { ActionClusterSample() } }

#Preview("Chip · Light") { PreviewFrame(.light) { ChipSample() } }
#Preview("Chip · Dark") { PreviewFrame(.dark) { ChipSample() } }
#Preview("Chip · Largest text") { PreviewFrame(.largestText) { ChipSample() } }

#Preview("TextField · Light") { PreviewFrame(.light) { TextFieldSample() } }
#Preview("TextField · Dark") { PreviewFrame(.dark) { TextFieldSample() } }
#Preview("TextField · Largest text") { PreviewFrame(.largestText) { TextFieldSample() } }

#Preview("Switch · Light") { PreviewFrame(.light) { SwitchSample() } }
#Preview("Switch · Dark") { PreviewFrame(.dark) { SwitchSample() } }
#Preview("Switch · Largest text") { PreviewFrame(.largestText) { SwitchSample() } }

#Preview("Slider · Light") { PreviewFrame(.light) { SliderSample() } }
#Preview("Slider · Dark") { PreviewFrame(.dark) { SliderSample() } }
#Preview("Slider · Largest text") { PreviewFrame(.largestText) { SliderSample() } }

#Preview("SegmentedControl · Light") { PreviewFrame(.light) { SegmentedControlSample() } }
#Preview("SegmentedControl · Dark") { PreviewFrame(.dark) { SegmentedControlSample() } }
#Preview("SegmentedControl · Largest text") { PreviewFrame(.largestText) { SegmentedControlSample() } }

#Preview("Picker · Light") { PreviewFrame(.light) { PickerSample() } }
#Preview("Picker · Dark") { PreviewFrame(.dark) { PickerSample() } }
#Preview("Picker · Largest text") { PreviewFrame(.largestText) { PickerSample() } }

#Preview("DatePicker · Light") { PreviewFrame(.light) { DatePickerSample() } }
#Preview("DatePicker · Dark") { PreviewFrame(.dark) { DatePickerSample() } }
#Preview("DatePicker · Largest text") { PreviewFrame(.largestText) { DatePickerSample() } }

#Preview("Stepper · Light") { PreviewFrame(.light) { StepperSample() } }
#Preview("Stepper · Dark") { PreviewFrame(.dark) { StepperSample() } }
#Preview("Stepper · Largest text") { PreviewFrame(.largestText) { StepperSample() } }

#Preview("Card · Light") { PreviewFrame(.light) { CardSample() } }
#Preview("Card · Dark") { PreviewFrame(.dark) { CardSample() } }
#Preview("Card · Largest text") { PreviewFrame(.largestText) { CardSample() } }

#Preview("ListGroup · Light") { PreviewFrame(.light) { ListGroupSample() } }
#Preview("ListGroup · Dark") { PreviewFrame(.dark) { ListGroupSample() } }
#Preview("ListGroup · Largest text") { PreviewFrame(.largestText) { ListGroupSample() } }

#Preview("ListRow · Light") { PreviewFrame(.light) { ListRowSample() } }
#Preview("ListRow · Dark") { PreviewFrame(.dark) { ListRowSample() } }
#Preview("ListRow · Largest text") { PreviewFrame(.largestText) { ListRowSample() } }

#Preview("Sheet · Light") { PreviewFrame(.light, scrolls: false) { SheetSample() } }
#Preview("Sheet · Dark") { PreviewFrame(.dark, scrolls: false) { SheetSample() } }
#Preview("Sheet · Largest text") { PreviewFrame(.largestText, scrolls: false) { SheetSample() } }

#Preview("Banner · Light") { PreviewFrame(.light) { BannerSample() } }
#Preview("Banner · Dark") { PreviewFrame(.dark) { BannerSample() } }
#Preview("Banner · Largest text") { PreviewFrame(.largestText) { BannerSample() } }

#Preview("Toast · Light") { PreviewFrame(.light) { ToastSample() } }
#Preview("Toast · Dark") { PreviewFrame(.dark) { ToastSample() } }
#Preview("Toast · Largest text") { PreviewFrame(.largestText) { ToastSample() } }

#Preview("EmptyState · Light") { PreviewFrame(.light) { EmptyStateSample() } }
#Preview("EmptyState · Dark") { PreviewFrame(.dark) { EmptyStateSample() } }
#Preview("EmptyState · Largest text") { PreviewFrame(.largestText) { EmptyStateSample() } }

#Preview("ErrorState · Light") { PreviewFrame(.light) { ErrorStateSample() } }
#Preview("ErrorState · Dark") { PreviewFrame(.dark) { ErrorStateSample() } }
#Preview("ErrorState · Largest text") { PreviewFrame(.largestText) { ErrorStateSample() } }

#Preview("MetricTile · Light") { PreviewFrame(.light) { MetricTileSample() } }
#Preview("MetricTile · Dark") { PreviewFrame(.dark) { MetricTileSample() } }
#Preview("MetricTile · Largest text") { PreviewFrame(.largestText) { MetricTileSample() } }

#Preview("Ring · Light") { PreviewFrame(.light) { RingSample() } }
#Preview("Ring · Dark") { PreviewFrame(.dark) { RingSample() } }
#Preview("Ring · Largest text") { PreviewFrame(.largestText) { RingSample() } }

#Preview("TrendChart · Light") { PreviewFrame(.light) { TrendChartSample() } }
#Preview("TrendChart · Dark") { PreviewFrame(.dark) { TrendChartSample() } }
#Preview("TrendChart · Largest text") { PreviewFrame(.largestText) { TrendChartSample() } }

#Preview("ZoneBar · Light") { PreviewFrame(.light) { ZoneBarSample() } }
#Preview("ZoneBar · Dark") { PreviewFrame(.dark) { ZoneBarSample() } }
#Preview("ZoneBar · Largest text") { PreviewFrame(.largestText) { ZoneBarSample() } }

#Preview("MacroBar · Light") { PreviewFrame(.light) { MacroBarSample() } }
#Preview("MacroBar · Dark") { PreviewFrame(.dark) { MacroBarSample() } }
#Preview("MacroBar · Largest text") { PreviewFrame(.largestText) { MacroBarSample() } }

#Preview("WeekStrip · Light") { PreviewFrame(.light) { WeekStripSample() } }
#Preview("WeekStrip · Dark") { PreviewFrame(.dark) { WeekStripSample() } }
#Preview("WeekStrip · Largest text") { PreviewFrame(.largestText) { WeekStripSample() } }
