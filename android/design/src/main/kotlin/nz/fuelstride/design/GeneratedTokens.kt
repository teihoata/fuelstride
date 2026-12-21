// Generated, do not edit. Source: design/src/tokens.ts, written by npm run tokens.

@file:Suppress("MagicNumber", "MayBeConst")

package nz.fuelstride.design

public object GeneratedTokens {
    public enum class Seed(public val hex: String) {
        BRAND("#1F8A70"),
        EMBER("#FF8A3D"),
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
            primary = 0xFF126B56L, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFFA3F2D7L,
            onPrimaryContainer = 0xFF005140L, secondary = 0xFF4B635AL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFFCEE9DDL, onSecondaryContainer = 0xFF344C43L, tertiary = 0xFF406376L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFC4E7FFL, onTertiaryContainer = 0xFF284B5DL,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFF5FBF6L, onSurface = 0xFF171D1AL, onSurfaceVariant = 0xFF3F4945L,
            surfaceContainerLowest = 0xFFFFFFFFL, surfaceContainerLow = 0xFFEFF5F1L, surfaceContainer = 0xFFE9EFEBL,
            surfaceContainerHigh = 0xFFE4EAE5L, surfaceContainerHighest = 0xFFDEE4E0L, outline = 0xFF6F7975L,
            outlineVariant = 0xFFBFC9C3L, scrim = 0xFF000000L, inverseSurface = 0xFF2B322FL,
            inverseOnSurface = 0xFFECF2EEL
        ),
        Seed.EMBER to ColorScheme(
            primary = 0xFF8C4F28L, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFFFFDBC9L,
            onPrimaryContainer = 0xFF6F3812L, secondary = 0xFF765847L, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFFFFDBC9L, onSecondaryContainer = 0xFF5C4131L, tertiary = 0xFF626032L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFE9E5ABL, onTertiaryContainer = 0xFF4A481DL,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFFF8F6L, onSurface = 0xFF221A15L, onSurfaceVariant = 0xFF52443CL,
            surfaceContainerLowest = 0xFFFFFFFFL, surfaceContainerLow = 0xFFFFF1EBL, surfaceContainer = 0xFFFCEAE2L,
            surfaceContainerHigh = 0xFFF6E5DDL, surfaceContainerHighest = 0xFFF0DFD7L, outline = 0xFF85746BL,
            outlineVariant = 0xFFD7C2B8L, scrim = 0xFF000000L, inverseSurface = 0xFF382E29L,
            inverseOnSurface = 0xFFFFEDE5L
        ),
        Seed.OCEAN to ColorScheme(
            primary = 0xFF445E91L, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFFD8E2FFL,
            onPrimaryContainer = 0xFF2C4678L, secondary = 0xFF575E71L, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFFDBE2F9L, onSecondaryContainer = 0xFF3F4759L, tertiary = 0xFF715573L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFCD7FBL, onTertiaryContainer = 0xFF583E5BL,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFF9F9FFL, onSurface = 0xFF1A1B20L, onSurfaceVariant = 0xFF44474FL,
            surfaceContainerLowest = 0xFFFFFFFFL, surfaceContainerLow = 0xFFF3F3FAL, surfaceContainer = 0xFFEEEDF4L,
            surfaceContainerHigh = 0xFFE8E7EFL, surfaceContainerHighest = 0xFFE2E2E9L, outline = 0xFF75777FL,
            outlineVariant = 0xFFC5C6D0L, scrim = 0xFF000000L, inverseSurface = 0xFF2F3036L,
            inverseOnSurface = 0xFFF0F0F7L
        ),
        Seed.VIOLET to ColorScheme(
            primary = 0xFF67548EL, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFFEADDFFL,
            onPrimaryContainer = 0xFF4F3D74L, secondary = 0xFF635B70L, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFFE9DEF8L, onSecondaryContainer = 0xFF4B4358L, tertiary = 0xFF7E525EL,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFFD9E1L, onTertiaryContainer = 0xFF643B46L,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFEF7FFL, onSurface = 0xFF1D1B20L, onSurfaceVariant = 0xFF49454EL,
            surfaceContainerLowest = 0xFFFFFFFFL, surfaceContainerLow = 0xFFF8F1FAL, surfaceContainer = 0xFFF2ECF4L,
            surfaceContainerHigh = 0xFFECE6EEL, surfaceContainerHighest = 0xFFE7E0E8L, outline = 0xFF7A757FL,
            outlineVariant = 0xFFCBC4CFL, scrim = 0xFF000000L, inverseSurface = 0xFF322F35L,
            inverseOnSurface = 0xFFF5EFF7L
        ),
        Seed.ROSE to ColorScheme(
            primary = 0xFF8C4A5EL, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFFFFD9E1L,
            onPrimaryContainer = 0xFF703346L, secondary = 0xFF74565EL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFFFFD9E1L, onSecondaryContainer = 0xFF5B3F46L, tertiary = 0xFF7C5734L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFFFDCC0L, onTertiaryContainer = 0xFF613F1FL,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFFF8F8L, onSurface = 0xFF22191BL, onSurfaceVariant = 0xFF514346L,
            surfaceContainerLowest = 0xFFFFFFFFL, surfaceContainerLow = 0xFFFFF0F2L, surfaceContainer = 0xFFFBEAECL,
            surfaceContainerHigh = 0xFFF5E4E7L, surfaceContainerHighest = 0xFFEFDFE1L, outline = 0xFF847376L,
            outlineVariant = 0xFFD6C2C5L, scrim = 0xFF000000L, inverseSurface = 0xFF382E30L,
            inverseOnSurface = 0xFFFEEDEFL
        ),
        Seed.GOLD to ColorScheme(
            primary = 0xFF785A0BL, onPrimary = 0xFFFFFFFFL, primaryContainer = 0xFFFFDEA0L,
            onPrimaryContainer = 0xFF5C4300L, secondary = 0xFF6C5C3FL, onSecondary = 0xFFFFFFFFL,
            secondaryContainer = 0xFFF5E0BBL, onSecondaryContainer = 0xFF53452AL, tertiary = 0xFF4B6546L,
            onTertiary = 0xFFFFFFFFL, tertiaryContainer = 0xFFCCEBC4L, onTertiaryContainer = 0xFF334D30L,
            error = 0xFFBA1A1AL, onError = 0xFFFFFFFFL, errorContainer = 0xFFFFDAD6L, onErrorContainer = 0xFF93000AL,
            surface = 0xFFFFF8F2L, onSurface = 0xFF1F1B13L, onSurfaceVariant = 0xFF4D4639L,
            surfaceContainerLowest = 0xFFFFFFFFL, surfaceContainerLow = 0xFFFDF2E5L, surfaceContainer = 0xFFF7ECDFL,
            surfaceContainerHigh = 0xFFF1E7D9L, surfaceContainerHighest = 0xFFEBE1D4L, outline = 0xFF7F7667L,
            outlineVariant = 0xFFD0C5B4L, scrim = 0xFF000000L, inverseSurface = 0xFF353027L,
            inverseOnSurface = 0xFFFAEFE2L
        )
    )

    public val darkSchemes: Map<Seed, ColorScheme> = mapOf(
        Seed.BRAND to ColorScheme(
            primary = 0xFF87D6BCL, onPrimary = 0xFF00382BL, primaryContainer = 0xFF005140L,
            onPrimaryContainer = 0xFFA3F2D7L, secondary = 0xFFB2CCC1L, onSecondary = 0xFF1E352DL,
            secondaryContainer = 0xFF344C43L, onSecondaryContainer = 0xFFCEE9DDL, tertiary = 0xFFA8CBE2L,
            onTertiary = 0xFF0D3446L, tertiaryContainer = 0xFF284B5DL, onTertiaryContainer = 0xFFC4E7FFL,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF0F1512L, onSurface = 0xFFDEE4E0L, onSurfaceVariant = 0xFFBFC9C3L,
            surfaceContainerLowest = 0xFF090F0DL, surfaceContainerLow = 0xFF171D1AL, surfaceContainer = 0xFF1B211EL,
            surfaceContainerHigh = 0xFF252B29L, surfaceContainerHighest = 0xFF303633L, outline = 0xFF89938EL,
            outlineVariant = 0xFF3F4945L, scrim = 0xFF000000L, inverseSurface = 0xFFDEE4E0L,
            inverseOnSurface = 0xFF2B322FL
        ),
        Seed.EMBER to ColorScheme(
            primary = 0xFFFFB68DL, onPrimary = 0xFF532200L, primaryContainer = 0xFF6F3812L,
            onPrimaryContainer = 0xFFFFDBC9L, secondary = 0xFFE5BFAAL, onSecondary = 0xFF432B1DL,
            secondaryContainer = 0xFF5C4131L, onSecondaryContainer = 0xFFFFDBC9L, tertiary = 0xFFCDC991L,
            onTertiary = 0xFF333208L, tertiaryContainer = 0xFF4A481DL, onTertiaryContainer = 0xFFE9E5ABL,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF1A120DL, onSurface = 0xFFF0DFD7L, onSurfaceVariant = 0xFFD7C2B8L,
            surfaceContainerLowest = 0xFF140D08L, surfaceContainerLow = 0xFF221A15L, surfaceContainer = 0xFF271E19L,
            surfaceContainerHigh = 0xFF312823L, surfaceContainerHighest = 0xFF3D332DL, outline = 0xFF9F8D84L,
            outlineVariant = 0xFF52443CL, scrim = 0xFF000000L, inverseSurface = 0xFFF0DFD7L,
            inverseOnSurface = 0xFF382E29L
        ),
        Seed.OCEAN to ColorScheme(
            primary = 0xFFAEC6FFL, onPrimary = 0xFF112F60L, primaryContainer = 0xFF2C4678L,
            onPrimaryContainer = 0xFFD8E2FFL, secondary = 0xFFBFC6DCL, onSecondary = 0xFF293041L,
            secondaryContainer = 0xFF3F4759L, onSecondaryContainer = 0xFFDBE2F9L, tertiary = 0xFFDEBCDFL,
            onTertiary = 0xFF402843L, tertiaryContainer = 0xFF583E5BL, onTertiaryContainer = 0xFFFCD7FBL,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF111318L, onSurface = 0xFFE2E2E9L, onSurfaceVariant = 0xFFC5C6D0L,
            surfaceContainerLowest = 0xFF0C0E13L, surfaceContainerLow = 0xFF1A1B20L, surfaceContainer = 0xFF1E1F25L,
            surfaceContainerHigh = 0xFF282A2FL, surfaceContainerHighest = 0xFF33353AL, outline = 0xFF8E9099L,
            outlineVariant = 0xFF44474FL, scrim = 0xFF000000L, inverseSurface = 0xFFE2E2E9L,
            inverseOnSurface = 0xFF2F3036L
        ),
        Seed.VIOLET to ColorScheme(
            primary = 0xFFD2BCFDL, onPrimary = 0xFF38265CL, primaryContainer = 0xFF4F3D74L,
            onPrimaryContainer = 0xFFEADDFFL, secondary = 0xFFCDC2DBL, onSecondary = 0xFF342D40L,
            secondaryContainer = 0xFF4B4358L, onSecondaryContainer = 0xFFE9DEF8L, tertiary = 0xFFF0B7C5L,
            onTertiary = 0xFF4A2530L, tertiaryContainer = 0xFF643B46L, onTertiaryContainer = 0xFFFFD9E1L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF151218L, onSurface = 0xFFE7E0E8L, onSurfaceVariant = 0xFFCBC4CFL,
            surfaceContainerLowest = 0xFF0F0D13L, surfaceContainerLow = 0xFF1D1B20L, surfaceContainer = 0xFF211F24L,
            surfaceContainerHigh = 0xFF2B292FL, surfaceContainerHighest = 0xFF36343AL, outline = 0xFF948F99L,
            outlineVariant = 0xFF49454EL, scrim = 0xFF000000L, inverseSurface = 0xFFE7E0E8L,
            inverseOnSurface = 0xFF322F35L
        ),
        Seed.ROSE to ColorScheme(
            primary = 0xFFFFB1C6L, onPrimary = 0xFF551D30L, primaryContainer = 0xFF703346L,
            onPrimaryContainer = 0xFFFFD9E1L, secondary = 0xFFE3BDC5L, onSecondary = 0xFF422930L,
            secondaryContainer = 0xFF5B3F46L, onSecondaryContainer = 0xFFFFD9E1L, tertiary = 0xFFEEBD93L,
            onTertiary = 0xFF472A0AL, tertiaryContainer = 0xFF613F1FL, onTertiaryContainer = 0xFFFFDCC0L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF191113L, onSurface = 0xFFEFDFE1L, onSurfaceVariant = 0xFFD6C2C5L,
            surfaceContainerLowest = 0xFF140C0EL, surfaceContainerLow = 0xFF22191BL, surfaceContainer = 0xFF261D1FL,
            surfaceContainerHigh = 0xFF31282AL, surfaceContainerHighest = 0xFF3C3234L, outline = 0xFF9E8C90L,
            outlineVariant = 0xFF514346L, scrim = 0xFF000000L, inverseSurface = 0xFFEFDFE1L,
            inverseOnSurface = 0xFF382E30L
        ),
        Seed.GOLD to ColorScheme(
            primary = 0xFFEAC16CL, onPrimary = 0xFF402D00L, primaryContainer = 0xFF5C4300L,
            onPrimaryContainer = 0xFFFFDEA0L, secondary = 0xFFD8C4A0L, onSecondary = 0xFF3B2F15L,
            secondaryContainer = 0xFF53452AL, onSecondaryContainer = 0xFFF5E0BBL, tertiary = 0xFFB1CFA9L,
            onTertiary = 0xFF1D361BL, tertiaryContainer = 0xFF334D30L, onTertiaryContainer = 0xFFCCEBC4L,
            error = 0xFFFFB4ABL, onError = 0xFF690005L, errorContainer = 0xFF93000AL, onErrorContainer = 0xFFFFDAD6L,
            surface = 0xFF17130BL, onSurface = 0xFFEBE1D4L, onSurfaceVariant = 0xFFD0C5B4L,
            surfaceContainerLowest = 0xFF110E07L, surfaceContainerLow = 0xFF1F1B13L, surfaceContainer = 0xFF241F17L,
            surfaceContainerHigh = 0xFF2E2921L, surfaceContainerHighest = 0xFF39342BL, outline = 0xFF998F80L,
            outlineVariant = 0xFF4D4639L, scrim = 0xFF000000L, inverseSurface = 0xFFEBE1D4L,
            inverseOnSurface = 0xFF353027L
        )
    )

    public data class DataColor(public val light: Long, public val dark: Long)

    public object DataColors {
        public object HeartRateZones {
            public val zone1: DataColor = DataColor(light = 0xFF2F6BD8L, dark = 0xFF8AB4FFL)
            public val zone2: DataColor = DataColor(light = 0xFF2E7D4FL, dark = 0xFF7FD49AL)
            public val zone3: DataColor = DataColor(light = 0xFF7A5B00L, dark = 0xFFE6C34AL)
            public val zone4: DataColor = DataColor(light = 0xFFB34A00L, dark = 0xFFFFB07AL)
            public val zone5: DataColor = DataColor(light = 0xFFB3261EL, dark = 0xFFFF8A80L)
        }

        public object SleepStages {
            public val awake: DataColor = DataColor(light = 0xFFA65E00L, dark = 0xFFFFC26BL)
            public val light: DataColor = DataColor(light = 0xFF3F6FB5L, dark = 0xFF9CC2FFL)
            public val deep: DataColor = DataColor(light = 0xFF3F4B9EL, dark = 0xFFA3AEFFL)
            public val rem: DataColor = DataColor(light = 0xFF8A3FA0L, dark = 0xFFE0A6F0L)
        }

        public object Macros {
            public val protein: DataColor = DataColor(light = 0xFF2E7D5BL, dark = 0xFF7AD5AAL)
            public val carbs: DataColor = DataColor(light = 0xFF8A6500L, dark = 0xFFF2C65CL)
            public val fat: DataColor = DataColor(light = 0xFFA2477AL, dark = 0xFFF2A1C8L)
        }
    }

    public object Shape {
        public val xs: Float = 8f
        public val sm: Float = 12f
        public val md: Float = 16f
        public val lg: Float = 28f
        public val full: Float = 999f
    }

    public object Spacing {
        public val xs: Float = 4f
        public val sm: Float = 8f
        public val md: Float = 12f
        public val lg: Float = 16f
        public val xl: Float = 24f
        public val xxl: Float = 32f
        public val xxxl: Float = 48f
        public val screenGutter: Float = 16f
        public val cardPadding: Float = 16f
        public val cardGap: Float = 12f
    }

    public data class TypeStyleToken(
        public val size: Float,
        public val lineHeight: Float,
        public val letterSpacing: Float,
        public val weight: Int
    )

    public object TypeScale {
        public val displayLarge: TypeStyleToken = TypeStyleToken(57f, 64f, -0.25f, 400)
        public val displayMedium: TypeStyleToken = TypeStyleToken(45f, 52f, 0f, 400)
        public val displaySmall: TypeStyleToken = TypeStyleToken(36f, 44f, 0f, 400)
        public val headlineLarge: TypeStyleToken = TypeStyleToken(32f, 40f, 0f, 400)
        public val headlineMedium: TypeStyleToken = TypeStyleToken(28f, 36f, 0f, 400)
        public val headlineSmall: TypeStyleToken = TypeStyleToken(24f, 32f, 0f, 400)
        public val titleLarge: TypeStyleToken = TypeStyleToken(22f, 28f, 0f, 400)
        public val titleMedium: TypeStyleToken = TypeStyleToken(16f, 24f, 0.15f, 500)
        public val titleSmall: TypeStyleToken = TypeStyleToken(14f, 20f, 0.1f, 500)
        public val bodyLarge: TypeStyleToken = TypeStyleToken(16f, 24f, 0.5f, 400)
        public val bodyMedium: TypeStyleToken = TypeStyleToken(14f, 20f, 0.25f, 400)
        public val bodySmall: TypeStyleToken = TypeStyleToken(12f, 16f, 0.4f, 400)
        public val labelLarge: TypeStyleToken = TypeStyleToken(14f, 20f, 0.1f, 500)
        public val labelMedium: TypeStyleToken = TypeStyleToken(12f, 16f, 0.5f, 500)
        public val labelSmall: TypeStyleToken = TypeStyleToken(11f, 16f, 0.5f, 500)
    }

    public data class SpringToken(
        public val dampingRatio: Float,
        public val stiffness: Float,
        public val response: Float
    )

    public object Motion {
        public val spatialFast: SpringToken = SpringToken(0.9f, 1400f, 0.1679f)
        public val spatialDefault: SpringToken = SpringToken(0.9f, 700f, 0.2375f)
        public val effectsDefault: SpringToken = SpringToken(1f, 1600f, 0.1571f)
    }
}
