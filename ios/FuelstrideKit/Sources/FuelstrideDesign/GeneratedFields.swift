// Generated, do not edit. Source: design/src/tokens.ts, written by npm run tokens.

import Foundation

extension GeneratedTokens {
    public struct FieldToken: Sendable, Equatable {
        public let light: [UInt32]
        public let dark: [UInt32]
        public let onField: UInt32
    }

    public struct FieldScrim: Sendable, Equatable {
        public let color: UInt32
        public let opacity: Double
        public let topOpacity: Double
        public let bottomOpacity: Double
    }

    public enum Fields {
        public static let stride = FieldToken(
            light: [0xFF004D3A, 0xFF007A5C, 0xFF00C48C, 0xFFC6F56B],
            dark: [0xFF003326, 0xFF005A44, 0xFF00C48C, 0xFFB7F26B],
            onField: 0xFFFFFFFF
        )
        public static let fuel = FieldToken(
            light: [0xFF5C1200, 0xFF9A2B00, 0xFFFF6B2C, 0xFFFFD166],
            dark: [0xFF3D0B00, 0xFF801F00, 0xFFFF6B2C, 0xFFFFD166],
            onField: 0xFFFFFFFF
        )
        public static let dusk = FieldToken(
            light: [0xFF17105A, 0xFF3523A8, 0xFF6C4DF4, 0xFFF28AB5],
            dark: [0xFF100A3D, 0xFF2B1B8A, 0xFF6C4DF4, 0xFFF07DB5],
            onField: 0xFFFFFFFF
        )
        public static let dawn = FieldToken(
            light: [0xFF004D3A, 0xFF007A5C, 0xFFFFA53D, 0xFFFF6B2C],
            dark: [0xFF003326, 0xFF005A44, 0xFFFF9F2E, 0xFFFF6B2C],
            onField: 0xFFFFFFFF
        )
        public static let scrim = FieldScrim(
            color: 0xFF000000,
            opacity: 0.35,
            topOpacity: 0,
            bottomOpacity: 0.35
        )
    }
}
