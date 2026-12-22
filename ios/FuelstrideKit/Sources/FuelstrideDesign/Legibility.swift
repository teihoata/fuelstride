/// Opacities that keep text readable where a screen lays it over colour, checked by tests.
public enum Legibility {
    /// The field's deep colour laid over the top of a hero, where a week strip's small text
    /// would otherwise sit on the highlight.
    public static let fieldTopShade = 0.7
    /// The least black behind a title that sits on generated recipe cover art.
    public static let coverTitleShade = 0.55
}
