// Generated, do not edit. Source: design/src/tokens.ts, written by npm run tokens.

@file:Suppress("MagicNumber", "MayBeConst")

package nz.fuelstride.design

public object GeneratedTokens {
    public enum class Seed(public val hex: String) {
        BRAND("#00C48C"),
        EMBER("#B5891B"),
        OCEAN("#2A6FDB"),
        VIOLET("#7A4FCC"),
        ROSE("#C23B6E"),
        GOLD("#B5891B")
    }

    public data class ColorScheme(
        public val primary: Long,
        public val onPrimary: Long,
        public val primaryContainer: Long,
        public val onPrimaryContainer: Long,
        public val secondary: Long,
        public val onSecondary: Long,
        public val secondaryContainer: Long,
        public val onSecondaryContainer: Long,
        public val tertiary: Long,
        public val onTertiary: Long,
        public val tertiaryContainer: Long,
        public val onTertiaryContainer: Long,
        public val error: Long,
        public val onError: Long,
        public val errorContainer: Long,
        public val onErrorContainer: Long,
        public val surface: Long,
        public val onSurface: Long,
        public val onSurfaceVariant: Long,
        public val surfaceContainerLowest: Long,
        public val surfaceContainerLow: Long,
        public val surfaceContainer: Long,
        public val surfaceContainerHigh: Long,
        public val surfaceContainerHighest: Long,
        public val outline: Long,
        public val outlineVariant: Long,
        public val scrim: Long,
        public val inverseSurface: Long,
        public val inverseOnSurface: Long
    )

    public val lightSchemes: Map<Seed, ColorScheme> = mapOf(
        Seed.BRAND to ColorScheme(
            primary = 0xFF006C4BL, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFF00C48CL,
            onPrimaryContainer = 0xFF004A33L, secondary = 0xFF532DDBL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFA83900L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFBF6EEL, onSurface = 0xFF1D1B16L, onSurfaceVariant = 0xFF504A40L,
            surfaceContainerLowest = 0xFFFEFBF5L, surfaceContainerLow = 0xFFF7F1E8L, surfaceContainer = 0xFFF4EDE3L,
            surfaceContainerHigh = 0xFFF0E9DFL, surfaceContainerHighest = 0xFFEDE6DAL, outline = 0xFF7D7466L,
            outlineVariant = 0xFFD2C9BAL, scrim = 0xFF000000L, inverseSurface = 0xFF302E29L,
            inverseOnSurface = 0xFFF4EFE6L
        ),
        Seed.EMBER to ColorScheme(
            primary = 0xFF765700L, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFF956E00L,
            onPrimaryContainer = 0xFFFFFBFFL, secondary = 0xFF532DDBL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFA83900L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFBF6EEL, onSurface = 0xFF1D1B16L, onSurfaceVariant = 0xFF504A40L,
            surfaceContainerLowest = 0xFFFEFBF5L, surfaceContainerLow = 0xFFF7F1E8L, surfaceContainer = 0xFFF4EDE3L,
            surfaceContainerHigh = 0xFFF0E9DFL, surfaceContainerHighest = 0xFFEDE6DAL, outline = 0xFF7D7466L,
            outlineVariant = 0xFFD2C9BAL, scrim = 0xFF000000L, inverseSurface = 0xFF302E29L,
            inverseOnSurface = 0xFFF4EFE6L
        ),
        Seed.OCEAN to ColorScheme(
            primary = 0xFF0056BBL, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFF2A6FDBL,
            onPrimaryContainer = 0xFFF9F9FFL, secondary = 0xFF532DDBL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFA83900L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFBF6EEL, onSurface = 0xFF1D1B16L, onSurfaceVariant = 0xFF504A40L,
            surfaceContainerLowest = 0xFFFEFBF5L, surfaceContainerLow = 0xFFF7F1E8L, surfaceContainer = 0xFFF4EDE3L,
            surfaceContainerHigh = 0xFFF0E9DFL, surfaceContainerHighest = 0xFFEDE6DAL, outline = 0xFF7D7466L,
            outlineVariant = 0xFFD2C9BAL, scrim = 0xFF000000L, inverseSurface = 0xFF302E29L,
            inverseOnSurface = 0xFFF4EFE6L
        ),
        Seed.VIOLET to ColorScheme(
            primary = 0xFF6134B2L, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFF7A4FCCL,
            onPrimaryContainer = 0xFFF0E5FFL, secondary = 0xFF532DDBL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFA83900L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFBF6EEL, onSurface = 0xFF1D1B16L, onSurfaceVariant = 0xFF504A40L,
            surfaceContainerLowest = 0xFFFEFBF5L, surfaceContainerLow = 0xFFF7F1E8L, surfaceContainer = 0xFFF4EDE3L,
            surfaceContainerHigh = 0xFFF0E9DFL, surfaceContainerHighest = 0xFFEDE6DAL, outline = 0xFF7D7466L,
            outlineVariant = 0xFFD2C9BAL, scrim = 0xFF000000L, inverseSurface = 0xFF302E29L,
            inverseOnSurface = 0xFFF4EFE6L
        ),
        Seed.ROSE to ColorScheme(
            primary = 0xFFA12056L, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFFC23B6EL,
            onPrimaryContainer = 0xFFFFEFF1L, secondary = 0xFF532DDBL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFA83900L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFBF6EEL, onSurface = 0xFF1D1B16L, onSurfaceVariant = 0xFF504A40L,
            surfaceContainerLowest = 0xFFFEFBF5L, surfaceContainerLow = 0xFFF7F1E8L, surfaceContainer = 0xFFF4EDE3L,
            surfaceContainerHigh = 0xFFF0E9DFL, surfaceContainerHighest = 0xFFEDE6DAL, outline = 0xFF7D7466L,
            outlineVariant = 0xFFD2C9BAL, scrim = 0xFF000000L, inverseSurface = 0xFF302E29L,
            inverseOnSurface = 0xFFF4EFE6L
        ),
        Seed.GOLD to ColorScheme(
            primary = 0xFF765700L, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFF956E00L,
            onPrimaryContainer = 0xFFFFFBFFL, secondary = 0xFF532DDBL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFA83900L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFBF6EEL, onSurface = 0xFF1D1B16L, onSurfaceVariant = 0xFF504A40L,
            surfaceContainerLowest = 0xFFFEFBF5L, surfaceContainerLow = 0xFFF7F1E8L, surfaceContainer = 0xFFF4EDE3L,
            surfaceContainerHigh = 0xFFF0E9DFL, surfaceContainerHighest = 0xFFEDE6DAL, outline = 0xFF7D7466L,
            outlineVariant = 0xFFD2C9BAL, scrim = 0xFF000000L, inverseSurface = 0xFF302E29L,
            inverseOnSurface = 0xFFF4EFE6L
        )
    )

    public val darkSchemes: Map<Seed, ColorScheme> = mapOf(
        Seed.BRAND to ColorScheme(
            primary = 0xFF41E0A6L, onPrimary = 0xFF003825L, primaryContainer = 0xFF00C48CL,
            onPrimaryContainer = 0xFF004A33L, secondary = 0xFFC9BFFFL, onSecondary = 0xFF2F009CL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFFFB59AL,
            onTertiary = 0xFF5B1B00L, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF0A0F0DL, onSurface = 0xFFE2E8E3L, onSurfaceVariant = 0xFFB9C4BCL,
            surfaceContainerLowest = 0xFF070B09L, surfaceContainerLow = 0xFF101613L, surfaceContainer = 0xFF141B18L,
            surfaceContainerHigh = 0xFF18201CL, surfaceContainerHighest = 0xFF1C2420L, outline = 0xFF87948CL,
            outlineVariant = 0xFF3B4640L, scrim = 0xFF000000L, inverseSurface = 0xFFE2E8E3L,
            inverseOnSurface = 0xFF1B231FL
        ),
        Seed.EMBER to ColorScheme(
            primary = 0xFFF1BF50L, onPrimary = 0xFF402D00L, primaryContainer = 0xFFB68A1CL,
            onPrimaryContainer = 0xFF372600L, secondary = 0xFFC9BFFFL, onSecondary = 0xFF2F009CL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFFFB59AL,
            onTertiary = 0xFF5B1B00L, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF0A0F0DL, onSurface = 0xFFE2E8E3L, onSurfaceVariant = 0xFFB9C4BCL,
            surfaceContainerLowest = 0xFF070B09L, surfaceContainerLow = 0xFF101613L, surfaceContainer = 0xFF141B18L,
            surfaceContainerHigh = 0xFF18201CL, surfaceContainerHighest = 0xFF1C2420L, outline = 0xFF87948CL,
            outlineVariant = 0xFF3B4640L, scrim = 0xFF000000L, inverseSurface = 0xFFE2E8E3L,
            inverseOnSurface = 0xFF1B231FL
        ),
        Seed.OCEAN to ColorScheme(
            primary = 0xFFAEC6FFL, onPrimary = 0xFF002E6AL, primaryContainer = 0xFF2A6FDBL,
            onPrimaryContainer = 0xFFF9F9FFL, secondary = 0xFFC9BFFFL, onSecondary = 0xFF2F009CL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFFFB59AL,
            onTertiary = 0xFF5B1B00L, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF0A0F0DL, onSurface = 0xFFE2E8E3L, onSurfaceVariant = 0xFFB9C4BCL,
            surfaceContainerLowest = 0xFF070B09L, surfaceContainerLow = 0xFF101613L, surfaceContainer = 0xFF141B18L,
            surfaceContainerHigh = 0xFF18201CL, surfaceContainerHighest = 0xFF1C2420L, outline = 0xFF87948CL,
            outlineVariant = 0xFF3B4640L, scrim = 0xFF000000L, inverseSurface = 0xFFE2E8E3L,
            inverseOnSurface = 0xFF1B231FL
        ),
        Seed.VIOLET to ColorScheme(
            primary = 0xFFD3BBFFL, onPrimary = 0xFF3F008EL, primaryContainer = 0xFF7A4FCCL,
            onPrimaryContainer = 0xFFF0E5FFL, secondary = 0xFFC9BFFFL, onSecondary = 0xFF2F009CL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFFFB59AL,
            onTertiary = 0xFF5B1B00L, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF0A0F0DL, onSurface = 0xFFE2E8E3L, onSurfaceVariant = 0xFFB9C4BCL,
            surfaceContainerLowest = 0xFF070B09L, surfaceContainerLow = 0xFF101613L, surfaceContainer = 0xFF141B18L,
            surfaceContainerHigh = 0xFF18201CL, surfaceContainerHighest = 0xFF1C2420L, outline = 0xFF87948CL,
            outlineVariant = 0xFF3B4640L, scrim = 0xFF000000L, inverseSurface = 0xFFE2E8E3L,
            inverseOnSurface = 0xFF1B231FL
        ),
        Seed.ROSE to ColorScheme(
            primary = 0xFFFFB1C6L, onPrimary = 0xFF650030L, primaryContainer = 0xFFC23B6EL,
            onPrimaryContainer = 0xFFFFEFF1L, secondary = 0xFFC9BFFFL, onSecondary = 0xFF2F009CL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFFFB59AL,
            onTertiary = 0xFF5B1B00L, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF0A0F0DL, onSurface = 0xFFE2E8E3L, onSurfaceVariant = 0xFFB9C4BCL,
            surfaceContainerLowest = 0xFF070B09L, surfaceContainerLow = 0xFF101613L, surfaceContainer = 0xFF141B18L,
            surfaceContainerHigh = 0xFF18201CL, surfaceContainerHighest = 0xFF1C2420L, outline = 0xFF87948CL,
            outlineVariant = 0xFF3B4640L, scrim = 0xFF000000L, inverseSurface = 0xFFE2E8E3L,
            inverseOnSurface = 0xFF1B231FL
        ),
        Seed.GOLD to ColorScheme(
            primary = 0xFFF1BF50L, onPrimary = 0xFF402D00L, primaryContainer = 0xFFB68A1CL,
            onPrimaryContainer = 0xFF372600L, secondary = 0xFFC9BFFFL, onSecondary = 0xFF2F009CL,
            secondaryContainer = 0xFF6C4DF4L, onSecondaryContainer = 0xFFF2ECFFL, tertiary = 0xFFFFB59AL,
            onTertiary = 0xFF5B1B00L, tertiaryContainer = 0xFFFF6B2CL, onTertiaryContainer = 0xFF5C1C00L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF0A0F0DL, onSurface = 0xFFE2E8E3L, onSurfaceVariant = 0xFFB9C4BCL,
            surfaceContainerLowest = 0xFF070B09L, surfaceContainerLow = 0xFF101613L, surfaceContainer = 0xFF141B18L,
            surfaceContainerHigh = 0xFF18201CL, surfaceContainerHighest = 0xFF1C2420L, outline = 0xFF87948CL,
            outlineVariant = 0xFF3B4640L, scrim = 0xFF000000L, inverseSurface = 0xFFE2E8E3L,
            inverseOnSurface = 0xFF1B231FL
        )
    )

    public data class DataColor(public val light: Long, public val dark: Long)

    public object HeartRateZones {
        public val zone1: DataColor = DataColor(light = 0xFF1F5FE0L, dark = 0xFF7FB2FFL)
        public val zone2: DataColor = DataColor(light = 0xFF00875FL, dark = 0xFF3CE6AEL)
        public val zone3: DataColor = DataColor(light = 0xFF8B6500L, dark = 0xFFFFC94DL)
        public val zone4: DataColor = DataColor(light = 0xFFC2410CL, dark = 0xFFFF9A5CL)
        public val zone5: DataColor = DataColor(light = 0xFFC2185BL, dark = 0xFFFF6E9CL)
    }

    public object SleepStages {
        public val awake: DataColor = DataColor(light = 0xFF8A5A00L, dark = 0xFFFFC857L)
        public val light: DataColor = DataColor(light = 0xFF1F6FBFL, dark = 0xFF7CC4FFL)
        public val deep: DataColor = DataColor(light = 0xFF4338CAL, dark = 0xFFA5AEFFL)
        public val rem: DataColor = DataColor(light = 0xFF7B2FBEL, dark = 0xFFD6A6FFL)
    }

    public object Macros {
        public val protein: DataColor = DataColor(light = 0xFF007F5FL, dark = 0xFF3CE6AEL)
        public val carbs: DataColor = DataColor(light = 0xFF8B6500L, dark = 0xFFFFC94DL)
        public val fat: DataColor = DataColor(light = 0xFFB02663L, dark = 0xFFFF8FB8L)
    }

    public object Aisles {
        public val produce: DataColor = DataColor(light = 0xFF1E7A3CL, dark = 0xFF6EDB8AL)
        public val bakery: DataColor = DataColor(light = 0xFF8A6418L, dark = 0xFFF0C76AL)
        public val meat_seafood: DataColor = DataColor(light = 0xFFA9432AL, dark = 0xFFFF8E73L)
        public val dairy_eggs: DataColor = DataColor(light = 0xFF8A6A2FL, dark = 0xFFFFE0A6L)
        public val chilled: DataColor = DataColor(light = 0xFF0F766EL, dark = 0xFF5EEAD4L)
        public val frozen: DataColor = DataColor(light = 0xFF2F6FD0L, dark = 0xFF8CC8FFL)
        public val pantry: DataColor = DataColor(light = 0xFF9A5B00L, dark = 0xFFFFB84DL)
        public val drinks: DataColor = DataColor(light = 0xFF0E7490L, dark = 0xFF67E8F9L)
        public val health: DataColor = DataColor(light = 0xFF5C7A00L, dark = 0xFFC7E86AL)
        public val household: DataColor = DataColor(light = 0xFF52606DL, dark = 0xFFAAB8C5L)
        public val other: DataColor = DataColor(light = 0xFF7A7164L, dark = 0xFFC9BFAEL)
    }

    public data class FieldToken(public val light: List<Long>, public val dark: List<Long>, public val onField: Long)

    public data class FieldScrim(
        public val color: Long,
        public val opacity: Float,
        public val topOpacity: Float,
        public val bottomOpacity: Float
    )

    public object Fields {
        public val stride: FieldToken = FieldToken(
            light = listOf(0xFF004D3AL, 0xFF007A5CL, 0xFF00C48CL, 0xFFC6F56BL),
            dark = listOf(0xFF003326L, 0xFF005A44L, 0xFF00C48CL, 0xFFB7F26BL),
            onField = 0xFFFFFFFFL
        )
        public val fuel: FieldToken = FieldToken(
            light = listOf(0xFF5C1200L, 0xFF9A2B00L, 0xFFFF6B2CL, 0xFFFFD166L),
            dark = listOf(0xFF3D0B00L, 0xFF801F00L, 0xFFFF6B2CL, 0xFFFFD166L),
            onField = 0xFFFFFFFFL
        )
        public val dusk: FieldToken = FieldToken(
            light = listOf(0xFF17105AL, 0xFF3523A8L, 0xFF6C4DF4L, 0xFFF28AB5L),
            dark = listOf(0xFF100A3DL, 0xFF2B1B8AL, 0xFF6C4DF4L, 0xFFF07DB5L),
            onField = 0xFFFFFFFFL
        )
        public val dawn: FieldToken = FieldToken(
            light = listOf(0xFF004D3AL, 0xFF007A5CL, 0xFFFFA53DL, 0xFFFF6B2CL),
            dark = listOf(0xFF003326L, 0xFF005A44L, 0xFFFF9F2EL, 0xFFFF6B2CL),
            onField = 0xFFFFFFFFL
        )
        public val scrim: FieldScrim = FieldScrim(
            color = 0xFF000000L,
            opacity = 0.35f,
            topOpacity = 0f,
            bottomOpacity = 0.35f
        )
    }

    public data class Scallop(public val lobes: Int, public val depth: Float)

    public object Shape {
        public val xs: Float = 8f
        public val sm: Float = 12f
        public val md: Float = 16f
        public val lg: Float = 28f
        public val xl: Float = 40f
        public val full: Float = 999f
        public val scallop: Scallop = Scallop(lobes = 12, depth = 0.12f)
    }

    public object Spacing {
        public val xs: Float = 4f
        public val sm: Float = 8f
        public val md: Float = 12f
        public val lg: Float = 16f
        public val xl: Float = 24f
        public val xxl: Float = 32f
        public val xxxl: Float = 48f
        public val xxxxl: Float = 64f
        public val screenGutter: Float = 20f
        public val cardPadding: Float = 20f
        public val cardGap: Float = 12f
    }

    public enum class TextWidth {
        NORMAL,
        EXPANDED
    }

    public data class TypeStyleToken(
        public val size: Float,
        public val lineHeight: Float,
        public val letterSpacing: Float,
        public val weight: Int,
        public val width: TextWidth = TextWidth.NORMAL,
        public val uppercase: Boolean = false
    )

    public object TypeScale {
        public val displayLarge: TypeStyleToken = typeStyle(57f, 64f, -0.25f, 700, TextWidth.NORMAL, false)
        public val displayMedium: TypeStyleToken = typeStyle(45f, 52f, 0f, 700, TextWidth.NORMAL, false)
        public val displaySmall: TypeStyleToken = typeStyle(36f, 44f, 0f, 700, TextWidth.NORMAL, false)
        public val headlineLarge: TypeStyleToken = typeStyle(32f, 40f, 0f, 700, TextWidth.NORMAL, false)
        public val headlineMedium: TypeStyleToken = typeStyle(28f, 36f, 0f, 700, TextWidth.NORMAL, false)
        public val headlineSmall: TypeStyleToken = typeStyle(24f, 32f, 0f, 700, TextWidth.NORMAL, false)
        public val titleLarge: TypeStyleToken = typeStyle(22f, 28f, 0f, 600, TextWidth.NORMAL, false)
        public val titleMedium: TypeStyleToken = typeStyle(16f, 24f, 0.15f, 600, TextWidth.NORMAL, false)
        public val titleSmall: TypeStyleToken = typeStyle(14f, 20f, 0.1f, 600, TextWidth.NORMAL, false)
        public val bodyLarge: TypeStyleToken = typeStyle(16f, 24f, 0.5f, 400, TextWidth.NORMAL, false)
        public val bodyMedium: TypeStyleToken = typeStyle(14f, 20f, 0.25f, 400, TextWidth.NORMAL, false)
        public val bodySmall: TypeStyleToken = typeStyle(12f, 16f, 0.4f, 400, TextWidth.NORMAL, false)
        public val labelLarge: TypeStyleToken = typeStyle(14f, 20f, 0.1f, 600, TextWidth.NORMAL, false)
        public val labelMedium: TypeStyleToken = typeStyle(12f, 16f, 0.5f, 600, TextWidth.NORMAL, false)
        public val labelSmall: TypeStyleToken = typeStyle(11f, 16f, 0.5f, 600, TextWidth.NORMAL, false)
        public val hero: TypeStyleToken = typeStyle(96f, 92f, 0f, 800, TextWidth.EXPANDED, false)
        public val heroSmall: TypeStyleToken = typeStyle(72f, 70f, 0f, 800, TextWidth.EXPANDED, false)
        public val statement: TypeStyleToken = typeStyle(40f, 42f, 0f, 800, TextWidth.EXPANDED, false)
        public val eyebrow: TypeStyleToken = typeStyle(12f, 16f, 0.96f, 700, TextWidth.NORMAL, true)
    }

    public data class SpringToken(
        public val dampingRatio: Float,
        public val stiffness: Float,
        public val response: Float
    )

    public object Motion {
        public val spatialFast: SpringToken = SpringToken(0.9f, 1400f, 0.1679f)
        public val spatialDefault: SpringToken = SpringToken(0.9f, 700f, 0.2375f)
        public val spatialBouncy: SpringToken = SpringToken(0.6f, 400f, 0.3142f)
        public val effectsDefault: SpringToken = SpringToken(1f, 1600f, 0.1571f)
    }
}

private fun typeStyle(
    size: Float,
    lineHeight: Float,
    letterSpacing: Float,
    weight: Int,
    width: GeneratedTokens.TextWidth = GeneratedTokens.TextWidth.NORMAL,
    uppercase: Boolean = false
): GeneratedTokens.TypeStyleToken = GeneratedTokens.TypeStyleToken(
    size = size,
    lineHeight = lineHeight,
    letterSpacing = letterSpacing,
    weight = weight,
    width = width,
    uppercase = uppercase
)
