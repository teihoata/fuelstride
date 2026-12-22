// Generated, do not edit. Source: design/src/glyphs.ts, written by npm run tokens.

import Foundation

extension GeneratedTokens {
    public enum GlyphID: String, CaseIterable, Sendable {
        case today
        case train
        case fuel
        case shop
        case coach
        case appMark

        public var label: String {
            switch self {
            case .today: "Today"
            case .train: "Train"
            case .fuel: "Fuel"
            case .shop: "Shop"
            case .coach: "Coach"
            case .appMark: "App mark"
            }
        }
    }

    public struct Glyph: Sendable, Equatable {
        public let id: GlyphID

        public init(id: GlyphID) {
            self.id = id
        }

        public var label: String { id.label }
    }

    public enum Glyphs {
        public static let today = Glyph(id: .today)
        public static let train = Glyph(id: .train)
        public static let fuel = Glyph(id: .fuel)
        public static let shop = Glyph(id: .shop)
        public static let coach = Glyph(id: .coach)
        public static let appMark = Glyph(id: .appMark)
        public static let all: [Glyph] = [
            today, train, fuel, shop, coach, appMark
        ]
    }
}

#if canImport(SwiftUI)
import SwiftUI

public extension GeneratedTokens.Glyph {
    /// The outline path, drawn with a 2-point rounded stroke on the 24 grid.
    var outlinePath: Path {
        switch id {
        case .today: Self.todayOutlinePath()
        case .train: Self.trainOutlinePath()
        case .fuel: Self.fuelOutlinePath()
        case .shop: Self.shopOutlinePath()
        case .coach: Self.coachOutlinePath()
        case .appMark: Self.appMarkOutlinePath()
        }
    }

    /// The solid form of the glyph on the same 24 grid.
    var filledPath: Path {
        switch id {
        case .today: Self.todayFilledPath()
        case .train: Self.trainFilledPath()
        case .fuel: Self.fuelFilledPath()
        case .shop: Self.shopFilledPath()
        case .coach: Self.coachFilledPath()
        case .appMark: Self.appMarkFilledPath()
        }
    }

    private static func todayOutlinePath() -> Path {
        var path = Path()
        path.move(to: pt(3.5, 19))
        path.addLine(to: pt(20.5, 19))
        path.move(to: pt(5.8, 19))
        path.addCurve(to: pt(12, 12.8), control1: pt(5.8, 15.58), control2: pt(8.58, 12.8))
        path.addCurve(to: pt(18.2, 19), control1: pt(15.42, 12.8), control2: pt(18.2, 15.58))
        path.move(to: pt(12, 4.2))
        path.addLine(to: pt(12, 8))
        path.move(to: pt(6.1, 6.6))
        path.addLine(to: pt(8.6, 9.1))
        path.move(to: pt(17.9, 6.6))
        path.addLine(to: pt(15.4, 9.1))
        return path
    }

    private static func todayFilledPath() -> Path {
        var path = Path()
        path.move(to: pt(5.8, 19))
        path.addCurve(to: pt(12, 12.8), control1: pt(5.8, 15.58), control2: pt(8.58, 12.8))
        path.addCurve(to: pt(18.2, 19), control1: pt(15.42, 12.8), control2: pt(18.2, 15.58))
        path.closeSubpath()
        path.move(to: pt(4, 18))
        path.addLine(to: pt(20, 18))
        path.addCurve(to: pt(21, 19), control1: pt(20.55, 18), control2: pt(21, 18.45))
        path.addCurve(to: pt(20, 20), control1: pt(21, 19.55), control2: pt(20.55, 20))
        path.addLine(to: pt(4, 20))
        path.addCurve(to: pt(3, 19), control1: pt(3.45, 20), control2: pt(3, 19.55))
        path.addCurve(to: pt(4, 18), control1: pt(3, 18.45), control2: pt(3.45, 18))
        path.closeSubpath()
        path.move(to: pt(10.9, 4.2))
        path.addLine(to: pt(10.9, 8))
        path.addCurve(to: pt(13.1, 8), control1: pt(10.9, 9.47), control2: pt(13.1, 9.47))
        path.addLine(to: pt(13.1, 4.2))
        path.addCurve(to: pt(10.9, 4.2), control1: pt(13.1, 2.73), control2: pt(10.9, 2.73))
        path.closeSubpath()
        path.move(to: pt(5.32, 7.38))
        path.addLine(to: pt(7.82, 9.88))
        path.addCurve(to: pt(9.38, 8.32), control1: pt(8.86, 10.91), control2: pt(10.41, 9.36))
        path.addLine(to: pt(6.88, 5.82))
        path.addCurve(to: pt(5.32, 7.38), control1: pt(5.84, 4.79), control2: pt(4.29, 6.34))
        path.closeSubpath()
        path.move(to: pt(17.12, 5.82))
        path.addLine(to: pt(14.62, 8.32))
        path.addCurve(to: pt(16.18, 9.88), control1: pt(13.59, 9.36), control2: pt(15.14, 10.91))
        path.addLine(to: pt(18.68, 7.38))
        path.addCurve(to: pt(17.12, 5.82), control1: pt(19.71, 6.34), control2: pt(18.16, 4.79))
        path.closeSubpath()
        return path
    }

    private static func trainOutlinePath() -> Path {
        var path = Path()
        path.move(to: pt(5.6, 6.8))
        path.addLine(to: pt(10.8, 12))
        path.addLine(to: pt(5.6, 17.2))
        path.move(to: pt(13.2, 6.8))
        path.addLine(to: pt(18.4, 12))
        path.addLine(to: pt(13.2, 17.2))
        return path
    }

    private static func trainFilledPath() -> Path {
        var path = Path()
        path.move(to: pt(4.26, 8.14))
        path.addLine(to: pt(9.46, 13.34))
        path.addCurve(to: pt(12.14, 10.66), control1: pt(11.25, 15.13), control2: pt(13.93, 12.45))
        path.addLine(to: pt(6.94, 5.46))
        path.addCurve(to: pt(4.26, 8.14), control1: pt(5.15, 3.67), control2: pt(2.47, 6.35))
        path.closeSubpath()
        path.move(to: pt(9.46, 10.66))
        path.addLine(to: pt(4.26, 15.86))
        path.addCurve(to: pt(6.94, 18.54), control1: pt(2.47, 17.65), control2: pt(5.15, 20.33))
        path.addLine(to: pt(12.14, 13.34))
        path.addCurve(to: pt(9.46, 10.66), control1: pt(13.93, 11.55), control2: pt(11.25, 8.87))
        path.closeSubpath()
        path.move(to: pt(11.86, 8.14))
        path.addLine(to: pt(17.06, 13.34))
        path.addCurve(to: pt(19.74, 10.66), control1: pt(18.85, 15.13), control2: pt(21.53, 12.45))
        path.addLine(to: pt(14.54, 5.46))
        path.addCurve(to: pt(11.86, 8.14), control1: pt(12.75, 3.67), control2: pt(10.07, 6.35))
        path.closeSubpath()
        path.move(to: pt(17.06, 10.66))
        path.addLine(to: pt(11.86, 15.86))
        path.addCurve(to: pt(14.54, 18.54), control1: pt(10.07, 17.65), control2: pt(12.75, 20.33))
        path.addLine(to: pt(19.74, 13.34))
        path.addCurve(to: pt(17.06, 10.66), control1: pt(21.53, 11.55), control2: pt(18.85, 8.87))
        path.closeSubpath()
        return path
    }

    private static func fuelOutlinePath() -> Path {
        var path = Path()
        path.move(to: pt(12.8, 2.6))
        path.addCurve(to: pt(9.7, 7.3), control1: pt(12.7, 4.8), control2: pt(11.1, 6))
        path.addCurve(to: pt(7.8, 9.5), control1: pt(8.9, 8), control2: pt(8.3, 8.7))
        path.addCurve(to: pt(6.2, 6.9), control1: pt(7.1, 8.9), control2: pt(6.5, 8))
        path.addCurve(to: pt(6, 14.9), control1: pt(4.7, 9.2), control2: pt(4.6, 12.4))
        path.addCurve(to: pt(12.9, 19.7), control1: pt(7.4, 17.5), control2: pt(10, 19.4))
        path.addCurve(to: pt(19.6, 14), control1: pt(16.3, 20), control2: pt(19.3, 17.4))
        path.addCurve(to: pt(17, 8), control1: pt(19.8, 11.7), control2: pt(18.7, 9.5))
        path.addCurve(to: pt(14, 3.6), control1: pt(15.7, 6.8), control2: pt(14.4, 5.3))
        path.addCurve(to: pt(12.8, 2.6), control1: pt(13.9, 3.2), control2: pt(13.5, 2.8))
        path.closeSubpath()
        return path
    }

    private static func fuelFilledPath() -> Path {
        var path = Path()
        path.move(to: pt(12.8, 2.6))
        path.addCurve(to: pt(9.7, 7.3), control1: pt(12.7, 4.8), control2: pt(11.1, 6))
        path.addCurve(to: pt(7.8, 9.5), control1: pt(8.9, 8), control2: pt(8.3, 8.7))
        path.addCurve(to: pt(6.2, 6.9), control1: pt(7.1, 8.9), control2: pt(6.5, 8))
        path.addCurve(to: pt(6, 14.9), control1: pt(4.7, 9.2), control2: pt(4.6, 12.4))
        path.addCurve(to: pt(12.9, 19.7), control1: pt(7.4, 17.5), control2: pt(10, 19.4))
        path.addCurve(to: pt(19.6, 14), control1: pt(16.3, 20), control2: pt(19.3, 17.4))
        path.addCurve(to: pt(17, 8), control1: pt(19.8, 11.7), control2: pt(18.7, 9.5))
        path.addCurve(to: pt(14, 3.6), control1: pt(15.7, 6.8), control2: pt(14.4, 5.3))
        path.addCurve(to: pt(12.8, 2.6), control1: pt(13.9, 3.2), control2: pt(13.5, 2.8))
        path.closeSubpath()
        return path
    }

    private static func shopOutlinePath() -> Path {
        var path = Path()
        path.move(to: pt(4.5, 9.5))
        path.addLine(to: pt(19.5, 9.5))
        path.addLine(to: pt(17.5, 19.5))
        path.addLine(to: pt(6.5, 19.5))
        path.closeSubpath()
        path.move(to: pt(8, 9.5))
        path.addCurve(to: pt(12, 4.8), control1: pt(8, 6.4), control2: pt(9.7, 4.8))
        path.addCurve(to: pt(16, 9.5), control1: pt(14.3, 4.8), control2: pt(16, 6.4))
        path.move(to: pt(10, 13))
        path.addLine(to: pt(10, 16.5))
        path.move(to: pt(14, 13))
        path.addLine(to: pt(14, 16.5))
        return path
    }

    private static func shopFilledPath() -> Path {
        var path = Path()
        path.move(to: pt(4.6, 8.5))
        path.addLine(to: pt(19.4, 8.5))
        path.addCurve(to: pt(20.7, 9.9), control1: pt(20.3, 8.5), control2: pt(20.9, 9.2))
        path.addLine(to: pt(19.1, 19))
        path.addCurve(to: pt(17.1, 20.5), control1: pt(18.9, 20), control2: pt(18.1, 20.5))
        path.addLine(to: pt(6.9, 20.5))
        path.addCurve(to: pt(4.9, 19), control1: pt(5.9, 20.5), control2: pt(5.1, 20))
        path.addLine(to: pt(3.3, 9.9))
        path.addCurve(to: pt(4.6, 8.5), control1: pt(3.1, 9.2), control2: pt(3.7, 8.5))
        path.closeSubpath()
        path.move(to: pt(7, 10))
        path.addCurve(to: pt(12, 3.8), control1: pt(7, 6.4), control2: pt(9, 3.8))
        path.addCurve(to: pt(17, 10), control1: pt(15, 3.8), control2: pt(17, 6.4))
        path.addLine(to: pt(15, 10))
        path.addCurve(to: pt(12, 5.8), control1: pt(15, 7.2), control2: pt(13.7, 5.8))
        path.addCurve(to: pt(9, 10), control1: pt(10.3, 5.8), control2: pt(9, 7.2))
        path.closeSubpath()
        path.move(to: pt(9, 13))
        path.addLine(to: pt(9, 16.5))
        path.addCurve(to: pt(11, 16.5), control1: pt(9, 17.83), control2: pt(11, 17.83))
        path.addLine(to: pt(11, 13))
        path.addCurve(to: pt(9, 13), control1: pt(11, 11.67), control2: pt(9, 11.67))
        path.closeSubpath()
        path.move(to: pt(13, 13))
        path.addLine(to: pt(13, 16.5))
        path.addCurve(to: pt(15, 16.5), control1: pt(13, 17.83), control2: pt(15, 17.83))
        path.addLine(to: pt(15, 13))
        path.addCurve(to: pt(13, 13), control1: pt(15, 11.67), control2: pt(13, 11.67))
        path.closeSubpath()
        return path
    }

    private static func coachOutlinePath() -> Path {
        var path = Path()
        path.move(to: pt(12, 3.5))
        path.addCurve(to: pt(20.5, 12), control1: pt(12.8, 8.2), control2: pt(15.8, 11.2))
        path.addCurve(to: pt(12, 20.5), control1: pt(15.8, 12.8), control2: pt(12.8, 15.8))
        path.addCurve(to: pt(3.5, 12), control1: pt(11.2, 15.8), control2: pt(8.2, 12.8))
        path.addCurve(to: pt(12, 3.5), control1: pt(8.2, 11.2), control2: pt(11.2, 8.2))
        path.closeSubpath()
        return path
    }

    private static func coachFilledPath() -> Path {
        var path = Path()
        path.move(to: pt(12, 3.5))
        path.addCurve(to: pt(20.5, 12), control1: pt(12.8, 8.2), control2: pt(15.8, 11.2))
        path.addCurve(to: pt(12, 20.5), control1: pt(15.8, 12.8), control2: pt(12.8, 15.8))
        path.addCurve(to: pt(3.5, 12), control1: pt(11.2, 15.8), control2: pt(8.2, 12.8))
        path.addCurve(to: pt(12, 3.5), control1: pt(8.2, 11.2), control2: pt(11.2, 8.2))
        path.closeSubpath()
        return path
    }

    private static func appMarkOutlinePath() -> Path {
        var path = Path()
        path.move(to: pt(5.6, 6.8))
        path.addLine(to: pt(10.8, 12))
        path.addLine(to: pt(5.6, 17.2))
        path.move(to: pt(13.2, 6.8))
        path.addLine(to: pt(18.4, 12))
        path.addLine(to: pt(13.2, 17.2))
        return path
    }

    private static func appMarkFilledPath() -> Path {
        var path = Path()
        path.move(to: pt(4.26, 8.14))
        path.addLine(to: pt(9.46, 13.34))
        path.addCurve(to: pt(12.14, 10.66), control1: pt(11.25, 15.13), control2: pt(13.93, 12.45))
        path.addLine(to: pt(6.94, 5.46))
        path.addCurve(to: pt(4.26, 8.14), control1: pt(5.15, 3.67), control2: pt(2.47, 6.35))
        path.closeSubpath()
        path.move(to: pt(9.46, 10.66))
        path.addLine(to: pt(4.26, 15.86))
        path.addCurve(to: pt(6.94, 18.54), control1: pt(2.47, 17.65), control2: pt(5.15, 20.33))
        path.addLine(to: pt(12.14, 13.34))
        path.addCurve(to: pt(9.46, 10.66), control1: pt(13.93, 11.55), control2: pt(11.25, 8.87))
        path.closeSubpath()
        path.move(to: pt(11.86, 8.14))
        path.addLine(to: pt(17.06, 13.34))
        path.addCurve(to: pt(19.74, 10.66), control1: pt(18.85, 15.13), control2: pt(21.53, 12.45))
        path.addLine(to: pt(14.54, 5.46))
        path.addCurve(to: pt(11.86, 8.14), control1: pt(12.75, 3.67), control2: pt(10.07, 6.35))
        path.closeSubpath()
        path.move(to: pt(17.06, 10.66))
        path.addLine(to: pt(11.86, 15.86))
        path.addCurve(to: pt(14.54, 18.54), control1: pt(10.07, 17.65), control2: pt(12.75, 20.33))
        path.addLine(to: pt(19.74, 13.34))
        path.addCurve(to: pt(17.06, 10.66), control1: pt(21.53, 11.55), control2: pt(18.85, 8.87))
        path.closeSubpath()
        return path
    }
}

private func pt(_ xValue: CGFloat, _ yValue: CGFloat) -> CGPoint {
    CGPoint(x: xValue, y: yValue)
}
#endif
