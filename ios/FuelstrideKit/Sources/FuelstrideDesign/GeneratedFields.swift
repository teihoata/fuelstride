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
    }

    public enum Fields {
        public static let stride = FieldToken(
            light: [0xFF005E47, 0xFF00A87A, 0xFF00C48C, 0xFF9EE85A],
            dark: [0xFF003D2E, 0xFF007A5C, 0xFF00C48C, 0xFFB7F26B],
            onField: 0xFFFFFFFF
        )
        public static let fuel = FieldToken(
            light: [0xFF7A1600, 0xFFD93400, 0xFFFF6B2C, 0xFFFFC44D],
            dark: [0xFF4D0D00, 0xFFA82400, 0xFFFF6B2C, 0xFFFFCF66],
            onField: 0xFFFFFFFF
        )
        public static let dusk = FieldToken(
            light: [0xFF1D1670, 0xFF3925B8, 0xFF6C4DF4, 0xFFE86AA6],
            dark: [0xFF100B47, 0xFF2A1A8C, 0xFF6C4DF4, 0xFFF07DB5],
            onField: 0xFFFFFFFF
        )
        public static let dawn = FieldToken(
            light: [0xFF007F5F, 0xFF58B96A, 0xFFFFB24D, 0xFFFF6B2C],
            dark: [0xFF004D39, 0xFF2E8A63, 0xFFFF8A3D, 0xFFFF5A1F],
            onField: 0xFFFFFFFF
        )
        public static let scrim = FieldScrim(color: 0xFF000000, opacity: 0.55)
    }
}
