import Foundation

/// Recipe tags as words. The library marks allergens `contains:tree_nuts` and seasons
/// `seasonal-autumn`, which are not for reading.
public enum RecipeTagText {
    public static func text(_ tag: String) -> String {
        if tag.hasPrefix("contains:") {
            return "contains \(tag.dropFirst("contains:".count).replacingOccurrences(of: "_", with: " "))"
        }
        if tag.hasPrefix("seasonal-") {
            return "\(tag.dropFirst("seasonal-".count)) season"
        }
        return tag
    }
}
