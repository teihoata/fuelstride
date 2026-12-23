/// How a disabled filled button looks: a faint neutral fill with a muted label that can still be
/// read. Fading the whole button lost the label on ink.
public enum DisabledFill {
    /// The opacity of `onSurface` used for the fill, over whatever is behind the button.
    public static let fillOpacity = 0.12
    /// The opacity of `onSurface` used for the label, over that fill.
    public static let labelOpacity = 0.6
}
