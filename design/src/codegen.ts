import { buildSchemes, type ColorSchemeHex, type SchemesBySeed } from './schemes.js';
import { GLYPHS, GLYPH_NAMES, type GlyphToken } from './glyphs.js';
import {
  DATA_COLOURS,
  FIELDS,
  FIELD_NAMES,
  FIELD_SCRIM,
  GENERATED_SEED_NAMES,
  MOTION,
  resolveSeed,
  ROLE_NAMES,
  SCALLOP,
  SEED_COLOURS,
  SHAPE,
  SPACING,
  TEXT_WIDTHS,
  TYPE_SCALE,
  type DataColorToken,
  type GeneratedSeedName,
  type SpringToken,
  type TextWidth,
} from './tokens.js';

export const GENERATED_KOTLIN_PATH =
  'android/design/src/main/kotlin/nz/fuelstride/design/GeneratedTokens.kt';
export const GENERATED_SWIFT_PATH =
  'ios/FuelstrideKit/Sources/FuelstrideDesign/GeneratedTokens.swift';
export const GENERATED_KOTLIN_GLYPHS_PATH =
  'android/design/src/main/kotlin/nz/fuelstride/design/GeneratedGlyphs.kt';
export const GENERATED_SWIFT_FIELDS_PATH =
  'ios/FuelstrideKit/Sources/FuelstrideDesign/GeneratedFields.swift';
export const GENERATED_SWIFT_GLYPHS_PATH =
  'ios/FuelstrideKit/Sources/FuelstrideDesign/GeneratedGlyphs.swift';

export interface GeneratedFile {
  readonly path: string;
  readonly content: string;
}

const GENERATED_HEADER =
  'Generated, do not edit. Source: design/src/tokens.ts, written by npm run tokens.';
const GENERATED_GLYPHS_HEADER =
  'Generated, do not edit. Source: design/src/glyphs.ts, written by npm run tokens.';

const KOTLIN_SEED_NAMES: Record<GeneratedSeedName, string> = {
  brand: 'BRAND',
  ember: 'EMBER',
  ocean: 'OCEAN',
  violet: 'VIOLET',
  rose: 'ROSE',
  gold: 'GOLD',
};

const KOTLIN_WIDTH_NAMES: Record<TextWidth, string> = {
  normal: 'NORMAL',
  expanded: 'EXPANDED',
};

const MAX_LINE_LENGTH = 120;

function argbHex(hex: string): string {
  return `FF${hex.slice(1).toUpperCase()}`;
}

function kotlinArgb(hex: string): string {
  return `0x${argbHex(hex)}L`;
}

function swiftArgb(hex: string): string {
  return `0x${argbHex(hex)}`;
}

function formatNumber(value: number): string {
  return String(value);
}

function kotlinFloat(value: number): string {
  return `${formatNumber(value)}f`;
}

function kotlinBoolean(value: boolean): string {
  return String(value);
}

function swiftBoolean(value: boolean): string {
  return String(value);
}

/** SwiftUI's spring response in seconds for a unit-mass spring with this stiffness. */
export function springResponse(stiffness: number): number {
  return Number(((2 * Math.PI) / Math.sqrt(stiffness)).toFixed(4));
}

function withResponse(spring: SpringToken): SpringToken & { readonly response: number } {
  return {
    dampingRatio: spring.dampingRatio,
    stiffness: spring.stiffness,
    response: springResponse(spring.stiffness),
  };
}

function wrapList(items: readonly string[], indent: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = '';
  items.forEach((item, index) => {
    const piece = index < items.length - 1 ? `${item},` : item;
    if (current.length === 0) {
      current = `${indent}${piece}`;
    } else if (`${current} ${piece}`.length <= maxWidth) {
      current = `${current} ${piece}`;
    } else {
      lines.push(current);
      current = `${indent}${piece}`;
    }
  });
  lines.push(current);
  return lines;
}

function kotlinStringExpression(text: string, indent: string): string[] {
  const lines: string[] = [];
  let remaining = text;
  const chunkSize = 80;
  let first = true;
  while (remaining.length > chunkSize) {
    let cut = remaining.lastIndexOf(' ', chunkSize);
    if (cut <= 0) {
      cut = chunkSize;
    }
    const lineIndent = first ? indent : `${indent}    `;
    lines.push(`${lineIndent}"${remaining.slice(0, cut + 1)}" +`);
    remaining = remaining.slice(cut + 1);
    first = false;
  }
  lines.push(`${first ? indent : `${indent}    `}"${remaining}"`);
  return lines;
}

function capitalize(name: string): string {
  return `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`;
}

function swiftIdentifier(name: string): string {
  const parts = name.split('_');
  const [first = '', ...rest] = parts;
  return `${first}${rest.map(capitalize).join('')}`;
}

function renderKotlinSchemes(schemes: SchemesBySeed, dark: boolean): string[] {
  const lines: string[] = [];
  const property = dark ? 'darkSchemes' : 'lightSchemes';
  lines.push(`    public val ${property}: Map<Seed, ColorScheme> = mapOf(`);
  GENERATED_SEED_NAMES.forEach((seed, index) => {
    const scheme = schemes[seed][dark ? 'dark' : 'light'];
    lines.push(`        Seed.${KOTLIN_SEED_NAMES[seed]} to ColorScheme(`);
    lines.push(
      ...wrapList(
        ROLE_NAMES.map((role) => `${role} = ${kotlinArgb(scheme[role])}`),
        '            ',
        MAX_LINE_LENGTH,
      ),
    );
    lines.push(`        )${index < GENERATED_SEED_NAMES.length - 1 ? ',' : ''}`);
  });
  lines.push('    )');
  lines.push('');
  return lines;
}

function renderKotlinDataColors(): string[] {
  const dataSets: readonly (readonly [string, Record<string, DataColorToken>])[] = [
    ['HeartRateZones', DATA_COLOURS.heartRateZones],
    ['SleepStages', DATA_COLOURS.sleepStages],
    ['Macros', DATA_COLOURS.macros],
    ['Aisles', DATA_COLOURS.aisles],
  ];
  const lines: string[] = [];
  lines.push('    public data class DataColor(public val light: Long, public val dark: Long)');
  lines.push('');
  dataSets.forEach(([name, values], setIndex) => {
    lines.push(`    public object ${name} {`);
    for (const [colorName, color] of Object.entries(values)) {
      lines.push(
        `        public val ${colorName}: DataColor = DataColor(light = ${kotlinArgb(color.light)}, dark = ${kotlinArgb(color.dark)})`,
      );
    }
    lines.push('    }');
    if (setIndex < dataSets.length - 1) {
      lines.push('');
    }
  });
  lines.push('');
  return lines;
}

function renderKotlinFields(): string[] {
  const lines: string[] = [];
  lines.push(
    '    public data class FieldToken(public val light: List<Long>, public val dark: List<Long>, public val onField: Long)',
  );
  lines.push('');
  lines.push('    public data class FieldScrim(');
  lines.push('        public val color: Long,');
  lines.push('        public val opacity: Float,');
  lines.push('        public val topOpacity: Float,');
  lines.push('        public val bottomOpacity: Float');
  lines.push('    )');
  lines.push('');
  lines.push('    public object Fields {');
  FIELD_NAMES.forEach((fieldName) => {
    const field = FIELDS[fieldName];
    lines.push(`        public val ${fieldName}: FieldToken = FieldToken(`);
    lines.push(`            light = listOf(${field.light.map(kotlinArgb).join(', ')}),`);
    lines.push(`            dark = listOf(${field.dark.map(kotlinArgb).join(', ')}),`);
    lines.push(`            onField = ${kotlinArgb(field.onField)}`);
    lines.push('        )');
  });
  lines.push('        public val scrim: FieldScrim = FieldScrim(');
  lines.push(`            color = ${kotlinArgb(FIELD_SCRIM.color)},`);
  lines.push(`            opacity = ${kotlinFloat(FIELD_SCRIM.opacity)},`);
  lines.push(`            topOpacity = ${kotlinFloat(FIELD_SCRIM.topOpacity)},`);
  lines.push(`            bottomOpacity = ${kotlinFloat(FIELD_SCRIM.bottomOpacity)}`);
  lines.push('        )');
  lines.push('    }');
  lines.push('');
  return lines;
}

function renderKotlinTypeScale(): string[] {
  const lines: string[] = [];
  lines.push('    public enum class TextWidth {');
  TEXT_WIDTHS.forEach((width, index) => {
    lines.push(`        ${KOTLIN_WIDTH_NAMES[width]}${index < TEXT_WIDTHS.length - 1 ? ',' : ''}`);
  });
  lines.push('    }');
  lines.push('');
  lines.push('    public data class TypeStyleToken(');
  lines.push('        public val size: Float,');
  lines.push('        public val lineHeight: Float,');
  lines.push('        public val letterSpacing: Float,');
  lines.push('        public val weight: Int,');
  lines.push('        public val width: TextWidth = TextWidth.NORMAL,');
  lines.push('        public val uppercase: Boolean = false');
  lines.push('    )');
  lines.push('');
  lines.push('    public object TypeScale {');
  for (const [name, style] of Object.entries(TYPE_SCALE)) {
    lines.push(
      `        public val ${name}: TypeStyleToken = typeStyle(${kotlinFloat(style.size)}, ${kotlinFloat(style.lineHeight)}, ${kotlinFloat(style.letterSpacing)}, ${String(style.weight)}, TextWidth.${KOTLIN_WIDTH_NAMES[style.width]}, ${kotlinBoolean(style.uppercase)})`,
    );
  }
  lines.push('    }');
  lines.push('');
  return lines;
}

function renderKotlin(): string {
  const schemes = buildSchemes();
  const lines: string[] = [
    `// ${GENERATED_HEADER}`,
    '',
    '@file:Suppress("MagicNumber", "MayBeConst")',
    '',
    'package nz.fuelstride.design',
    '',
    'public object GeneratedTokens {',
    '    public enum class Seed(public val hex: String) {',
  ];
  GENERATED_SEED_NAMES.forEach((seed, index) => {
    const colour = SEED_COLOURS[resolveSeed(seed)];
    lines.push(
      `        ${KOTLIN_SEED_NAMES[seed]}("${colour}")${index < GENERATED_SEED_NAMES.length - 1 ? ',' : ''}`,
    );
  });
  lines.push('    }');
  lines.push('');
  lines.push('    public data class ColorScheme(');
  ROLE_NAMES.forEach((role, index) => {
    lines.push(`        public val ${role}: Long${index < ROLE_NAMES.length - 1 ? ',' : ''}`);
  });
  lines.push('    )');
  lines.push('');
  lines.push(...renderKotlinSchemes(schemes, false));
  lines.push(...renderKotlinSchemes(schemes, true));
  lines.push(...renderKotlinDataColors());
  lines.push(...renderKotlinFields());

  lines.push('    public data class Scallop(public val lobes: Int, public val depth: Float)');
  lines.push('');
  lines.push('    public object Shape {');
  for (const [name, value] of Object.entries(SHAPE)) {
    lines.push(`        public val ${name}: Float = ${kotlinFloat(value)}`);
  }
  lines.push(
    `        public val scallop: Scallop = Scallop(lobes = ${String(SCALLOP.lobes)}, depth = ${kotlinFloat(SCALLOP.depth)})`,
  );
  lines.push('    }');
  lines.push('');

  lines.push('    public object Spacing {');
  for (const [name, value] of Object.entries(SPACING)) {
    lines.push(`        public val ${name}: Float = ${kotlinFloat(value)}`);
  }
  lines.push('    }');
  lines.push('');
  lines.push(...renderKotlinTypeScale());

  lines.push('    public data class SpringToken(');
  lines.push('        public val dampingRatio: Float,');
  lines.push('        public val stiffness: Float,');
  lines.push('        public val response: Float');
  lines.push('    )');
  lines.push('');
  lines.push('    public object Motion {');
  const springs: readonly (readonly [string, SpringToken])[] = [
    ['spatialFast', MOTION.spatial.fast],
    ['spatialDefault', MOTION.spatial.default],
    ['spatialBouncy', MOTION.spatial.bouncy],
    ['effectsDefault', MOTION.effects.default],
  ];
  for (const [name, spring] of springs) {
    const token = withResponse(spring);
    lines.push(
      `        public val ${name}: SpringToken = SpringToken(${kotlinFloat(token.dampingRatio)}, ${kotlinFloat(token.stiffness)}, ${kotlinFloat(token.response)})`,
    );
  }
  lines.push('    }');
  lines.push('}');
  lines.push('');
  lines.push('private fun typeStyle(');
  lines.push('    size: Float,');
  lines.push('    lineHeight: Float,');
  lines.push('    letterSpacing: Float,');
  lines.push('    weight: Int,');
  lines.push('    width: GeneratedTokens.TextWidth = GeneratedTokens.TextWidth.NORMAL,');
  lines.push('    uppercase: Boolean = false');
  lines.push('): GeneratedTokens.TypeStyleToken = GeneratedTokens.TypeStyleToken(');
  lines.push('    size = size,');
  lines.push('    lineHeight = lineHeight,');
  lines.push('    letterSpacing = letterSpacing,');
  lines.push('    weight = weight,');
  lines.push('    width = width,');
  lines.push('    uppercase = uppercase');
  lines.push(')');
  lines.push('');
  return lines.join('\n');
}

function renderKotlinGlyphs(): string {
  const lines: string[] = [
    `// ${GENERATED_GLYPHS_HEADER}`,
    '',
    '@file:Suppress("MagicNumber")',
    '',
    'package nz.fuelstride.design',
    '',
    'import androidx.compose.ui.graphics.Color',
    'import androidx.compose.ui.graphics.SolidColor',
    'import androidx.compose.ui.graphics.StrokeCap',
    'import androidx.compose.ui.graphics.StrokeJoin',
    'import androidx.compose.ui.graphics.vector.ImageVector',
    'import androidx.compose.ui.graphics.vector.addPathNodes',
    'import androidx.compose.ui.unit.dp',
    '',
    '/**',
    ' * Fuelstride tab glyphs and app mark as Compose ImageVectors on a 24-unit grid.',
    ' * Outline forms use 2-unit rounded strokes, from docs/DESIGN_LANGUAGE.md §7.',
    ' */',
    'public object GeneratedGlyphs {',
  ];
  GLYPH_NAMES.forEach((name) => {
    const glyph = GLYPHS[name];
    const property = capitalize(name);
    lines.push(`    public val ${property}Outline: ImageVector = glyphOutline(`);
    lines.push(`        name = "${property}Outline",`);
    lines.push('        pathData =');
    lines.push(...kotlinStringExpression(glyph.outline.join(' '), '            '));
    lines.push('    )');
    lines.push(`    public val ${property}Filled: ImageVector = glyphFilled(`);
    lines.push(`        name = "${property}Filled",`);
    lines.push('        pathData =');
    lines.push(...kotlinStringExpression(glyph.filled.join(' '), '            '));
    lines.push('    )');
  });
  lines.push('');
  lines.push(
    '    private fun glyphOutline(name: String, pathData: String): ImageVector = ImageVector.Builder(',
  );
  lines.push('        name = name,');
  lines.push('        defaultWidth = 24.dp,');
  lines.push('        defaultHeight = 24.dp,');
  lines.push('        viewportWidth = 24f,');
  lines.push('        viewportHeight = 24f');
  lines.push('    ).addPath(');
  lines.push('        pathData = addPathNodes(pathData),');
  lines.push('        fill = null,');
  lines.push('        stroke = SolidColor(Color.Black),');
  lines.push('        strokeLineWidth = 2f,');
  lines.push('        strokeLineCap = StrokeCap.Round,');
  lines.push('        strokeLineJoin = StrokeJoin.Round');
  lines.push('    ).build()');
  lines.push('');
  lines.push(
    '    private fun glyphFilled(name: String, pathData: String): ImageVector = ImageVector.Builder(',
  );
  lines.push('        name = name,');
  lines.push('        defaultWidth = 24.dp,');
  lines.push('        defaultHeight = 24.dp,');
  lines.push('        viewportWidth = 24f,');
  lines.push('        viewportHeight = 24f');
  lines.push('    ).addPath(');
  lines.push('        pathData = addPathNodes(pathData),');
  lines.push('        fill = SolidColor(Color.Black)');
  lines.push('    ).build()');
  lines.push('}');
  lines.push('');
  return lines.join('\n');
}

function renderSwiftSchemes(schemes: SchemesBySeed, dark: boolean): string[] {
  const lines: string[] = [];
  const property = dark ? 'darkSchemes' : 'lightSchemes';
  lines.push(`    public static let ${property}: [Seed: ColorScheme] = [`);
  GENERATED_SEED_NAMES.forEach((seed, index) => {
    const scheme: ColorSchemeHex = schemes[seed][dark ? 'dark' : 'light'];
    lines.push(`        .${seed}: ColorScheme([`);
    lines.push(
      ...wrapList(
        ROLE_NAMES.map((role) => swiftArgb(scheme[role])),
        '            ',
        MAX_LINE_LENGTH,
      ),
    );
    lines.push(`        ])${index < GENERATED_SEED_NAMES.length - 1 ? ',' : ''}`);
  });
  lines.push('    ]');
  lines.push('');
  return lines;
}

function renderSwiftDataColors(): string[] {
  const dataSets: readonly (readonly [string, Record<string, DataColorToken>])[] = [
    ['HeartRateZones', DATA_COLOURS.heartRateZones],
    ['SleepStages', DATA_COLOURS.sleepStages],
    ['Macros', DATA_COLOURS.macros],
    ['Aisles', DATA_COLOURS.aisles],
  ];
  const lines: string[] = [];
  lines.push('    public struct DataColor: Sendable, Equatable {');
  lines.push('        public let light: UInt32');
  lines.push('        public let dark: UInt32');
  lines.push('    }');
  lines.push('');
  dataSets.forEach(([name, values], setIndex) => {
    lines.push(`    public enum ${name} {`);
    for (const [colorName, color] of Object.entries(values)) {
      lines.push(
        `        public static let ${swiftIdentifier(colorName)} = DataColor(light: ${swiftArgb(color.light)}, dark: ${swiftArgb(color.dark)})`,
      );
    }
    lines.push('    }');
    if (setIndex < dataSets.length - 1) {
      lines.push('');
    }
  });
  lines.push('');
  return lines;
}

function renderSwiftTypeScale(): string[] {
  const lines: string[] = [];
  lines.push('    public enum TextWidth: String, Sendable {');
  for (const width of TEXT_WIDTHS) {
    lines.push(`        case ${width}`);
  }
  lines.push('    }');
  lines.push('');
  lines.push('    public struct TypeStyleToken: Sendable, Equatable {');
  lines.push('        public let size: CGFloat');
  lines.push('        public let lineHeight: CGFloat');
  lines.push('        public let letterSpacing: CGFloat');
  lines.push('        public let weight: Int');
  lines.push('        public let width: TextWidth');
  lines.push('        public let uppercase: Bool');
  lines.push('    }');
  lines.push('');
  lines.push('    fileprivate static func style(');
  lines.push('        _ size: CGFloat,');
  lines.push('        _ lineHeight: CGFloat,');
  lines.push('        _ letterSpacing: CGFloat,');
  lines.push('        _ weight: Int');
  lines.push('    ) -> TypeStyleToken {');
  lines.push('        TypeStyleToken(');
  lines.push('            size: size,');
  lines.push('            lineHeight: lineHeight,');
  lines.push('            letterSpacing: letterSpacing,');
  lines.push('            weight: weight,');
  lines.push('            width: .normal,');
  lines.push('            uppercase: false');
  lines.push('        )');
  lines.push('    }');
  lines.push('');
  lines.push('    public enum TypeScale {');
  for (const [name, style] of Object.entries(TYPE_SCALE)) {
    if (style.width === 'normal' && !style.uppercase) {
      lines.push(
        `        public static let ${name} = GeneratedTokens.style(${formatNumber(style.size)}, ${formatNumber(style.lineHeight)}, ${formatNumber(style.letterSpacing)}, ${String(style.weight)})`,
      );
    } else {
      lines.push(`        public static let ${name} = TypeStyleToken(`);
      lines.push(`            size: ${formatNumber(style.size)},`);
      lines.push(`            lineHeight: ${formatNumber(style.lineHeight)},`);
      lines.push(`            letterSpacing: ${formatNumber(style.letterSpacing)},`);
      lines.push(`            weight: ${String(style.weight)},`);
      lines.push(`            width: .${style.width},`);
      lines.push(`            uppercase: ${swiftBoolean(style.uppercase)}`);
      lines.push('        )');
    }
  }
  lines.push('    }');
  lines.push('');
  return lines;
}

function renderSwiftTokens(): string {
  const schemes = buildSchemes();
  const lines: string[] = [
    `// ${GENERATED_HEADER}`,
    '',
    'import Foundation',
    '',
    'public enum GeneratedTokens {',
    '    public enum Seed: String, CaseIterable, Sendable {',
  ];
  for (const seed of GENERATED_SEED_NAMES) {
    lines.push(`        case ${seed}`);
  }
  lines.push('');
  lines.push('        public var hex: String {');
  lines.push('            switch self {');
  for (const seed of GENERATED_SEED_NAMES) {
    lines.push(`            case .${seed}: "${SEED_COLOURS[resolveSeed(seed)]}"`);
  }
  lines.push('            }');
  lines.push('        }');
  lines.push('    }');
  lines.push('');

  lines.push('    public struct ColorScheme: Sendable, Equatable {');
  lines.push('        private let values: [UInt32]');
  lines.push('');
  lines.push('        internal init(_ values: [UInt32]) {');
  lines.push('            self.values = values');
  lines.push('        }');
  lines.push('');
  ROLE_NAMES.forEach((role, index) => {
    lines.push(`        public var ${role}: UInt32 { values[${String(index)}] }`);
  });
  lines.push('    }');
  lines.push('');
  lines.push(...renderSwiftSchemes(schemes, false));
  lines.push(...renderSwiftSchemes(schemes, true));
  lines.push(...renderSwiftDataColors());

  lines.push('    public struct Scallop: Sendable, Equatable {');
  lines.push('        public let lobes: Int');
  lines.push('        public let depth: Double');
  lines.push('    }');
  lines.push('');
  lines.push('    public enum Shape {');
  for (const [name, value] of Object.entries(SHAPE)) {
    lines.push(`        public static let ${name}: CGFloat = ${formatNumber(value)}`);
  }
  lines.push(
    `        public static let scallop = Scallop(lobes: ${String(SCALLOP.lobes)}, depth: ${formatNumber(SCALLOP.depth)})`,
  );
  lines.push('    }');
  lines.push('');

  lines.push('    public enum Spacing {');
  for (const [name, value] of Object.entries(SPACING)) {
    lines.push(`        public static let ${name}: CGFloat = ${formatNumber(value)}`);
  }
  lines.push('    }');
  lines.push('');
  lines.push(...renderSwiftTypeScale());

  lines.push('    public struct SpringToken: Sendable, Equatable {');
  lines.push('        public let dampingRatio: Double');
  lines.push('        public let stiffness: Double');
  lines.push('        public let response: Double');
  lines.push('    }');
  lines.push('');
  lines.push('    public enum Motion {');
  const springs: readonly (readonly [string, SpringToken])[] = [
    ['spatialFast', MOTION.spatial.fast],
    ['spatialDefault', MOTION.spatial.default],
    ['spatialBouncy', MOTION.spatial.bouncy],
    ['effectsDefault', MOTION.effects.default],
  ];
  for (const [name, spring] of springs) {
    const token = withResponse(spring);
    lines.push(
      `        public static let ${name} = SpringToken(dampingRatio: ${formatNumber(token.dampingRatio)}, stiffness: ${formatNumber(token.stiffness)}, response: ${formatNumber(token.response)})`,
    );
  }
  lines.push('    }');
  lines.push('}');
  lines.push('');
  return lines.join('\n');
}

function renderSwiftFields(): string {
  const lines: string[] = [
    `// ${GENERATED_HEADER}`,
    '',
    'import Foundation',
    '',
    'extension GeneratedTokens {',
    '    public struct FieldToken: Sendable, Equatable {',
    '        public let light: [UInt32]',
    '        public let dark: [UInt32]',
    '        public let onField: UInt32',
    '    }',
    '',
    '    public struct FieldScrim: Sendable, Equatable {',
    '        public let color: UInt32',
    '        public let opacity: Double',
    '        public let topOpacity: Double',
    '        public let bottomOpacity: Double',
    '    }',
    '',
    '    public enum Fields {',
  ];
  FIELD_NAMES.forEach((fieldName) => {
    const field = FIELDS[fieldName];
    lines.push(`        public static let ${fieldName} = FieldToken(`);
    lines.push(`            light: [${field.light.map(swiftArgb).join(', ')}],`);
    lines.push(`            dark: [${field.dark.map(swiftArgb).join(', ')}],`);
    lines.push(`            onField: ${swiftArgb(field.onField)}`);
    lines.push('        )');
  });
  lines.push('        public static let scrim = FieldScrim(');
  lines.push(`            color: ${swiftArgb(FIELD_SCRIM.color)},`);
  lines.push(`            opacity: ${formatNumber(FIELD_SCRIM.opacity)},`);
  lines.push(`            topOpacity: ${formatNumber(FIELD_SCRIM.topOpacity)},`);
  lines.push(`            bottomOpacity: ${formatNumber(FIELD_SCRIM.bottomOpacity)}`);
  lines.push('        )');
  lines.push('    }');
  lines.push('}');
  lines.push('');
  return lines.join('\n');
}

interface PathPoint {
  readonly x: number;
  readonly y: number;
}

export type GlyphPathCommand =
  | { readonly kind: 'M'; readonly point: PathPoint }
  | { readonly kind: 'L'; readonly point: PathPoint }
  | {
      readonly kind: 'C';
      readonly control1: PathPoint;
      readonly control2: PathPoint;
      readonly point: PathPoint;
    }
  | { readonly kind: 'Q'; readonly control: PathPoint; readonly point: PathPoint }
  | { readonly kind: 'Z' };

/** Parses the absolute M/L/C/Q/Z path data used by the glyph tokens. */
export function parseGlyphPath(pathData: string): GlyphPathCommand[] {
  const tokens = pathData.match(/[MLCQZ]|-?\d+(?:\.\d+)?/g) ?? [];
  const commands: GlyphPathCommand[] = [];
  let index = 0;
  let current: 'M' | 'L' | 'C' | 'Q' | 'Z' | undefined;
  const nextPoint = (): PathPoint => {
    const x = Number(tokens[index]);
    const y = Number(tokens[index + 1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error(`Malformed path data near "${tokens.slice(index, index + 4).join(' ')}"`);
    }
    index += 2;
    return { x, y };
  };
  let token: string | undefined;
  while ((token = tokens[index]) !== undefined) {
    if (/^[MLCQZ]$/.test(token)) {
      current = token as 'M' | 'L' | 'C' | 'Q' | 'Z';
      index += 1;
      if (current === 'Z') {
        commands.push({ kind: 'Z' });
        current = undefined;
        continue;
      }
    }
    if (current === undefined) {
      throw new Error(`Path data coordinate before a command at token ${String(index)}`);
    }
    if (current === 'M') {
      commands.push({ kind: 'M', point: nextPoint() });
      current = 'L';
    } else if (current === 'L') {
      commands.push({ kind: 'L', point: nextPoint() });
    } else if (current === 'C') {
      const control1 = nextPoint();
      const control2 = nextPoint();
      const point = nextPoint();
      commands.push({ kind: 'C', control1, control2, point });
    } else {
      const control = nextPoint();
      const point = nextPoint();
      commands.push({ kind: 'Q', control, point });
    }
  }
  return commands;
}

function swiftPoint(point: PathPoint): string {
  return `pt(${formatNumber(point.x)}, ${formatNumber(point.y)})`;
}

function renderSwiftPathFunction(
  functionName: string,
  glyph: GlyphToken,
  form: 'outline' | 'filled',
): string[] {
  const commands = glyph[form].flatMap((path) => parseGlyphPath(path));
  const lines: string[] = [
    `    private static func ${functionName}() -> Path {`,
    '        var path = Path()',
  ];
  for (const command of commands) {
    switch (command.kind) {
      case 'M':
        lines.push(`        path.move(to: ${swiftPoint(command.point)})`);
        break;
      case 'L':
        lines.push(`        path.addLine(to: ${swiftPoint(command.point)})`);
        break;
      case 'C':
        lines.push(
          `        path.addCurve(to: ${swiftPoint(command.point)}, control1: ${swiftPoint(command.control1)}, control2: ${swiftPoint(command.control2)})`,
        );
        break;
      case 'Q':
        lines.push(
          `        path.addQuadCurve(to: ${swiftPoint(command.point)}, control: ${swiftPoint(command.control)})`,
        );
        break;
      case 'Z':
        lines.push('        path.closeSubpath()');
        break;
    }
  }
  lines.push('        return path');
  lines.push('    }');
  return lines;
}

function renderSwiftGlyphs(): string {
  const lines: string[] = [
    `// ${GENERATED_GLYPHS_HEADER}`,
    '',
    'import Foundation',
    '',
    'extension GeneratedTokens {',
    '    public enum GlyphID: String, CaseIterable, Sendable {',
  ];
  for (const name of GLYPH_NAMES) {
    lines.push(`        case ${name}`);
  }
  lines.push('');
  lines.push('        public var label: String {');
  lines.push('            switch self {');
  for (const name of GLYPH_NAMES) {
    lines.push(`            case .${name}: "${GLYPHS[name].label}"`);
  }
  lines.push('            }');
  lines.push('        }');
  lines.push('    }');
  lines.push('');
  lines.push('    public struct Glyph: Sendable, Equatable {');
  lines.push('        public let id: GlyphID');
  lines.push('');
  lines.push('        public init(id: GlyphID) {');
  lines.push('            self.id = id');
  lines.push('        }');
  lines.push('');
  lines.push('        public var label: String { id.label }');
  lines.push('    }');
  lines.push('');
  lines.push('    public enum Glyphs {');
  for (const name of GLYPH_NAMES) {
    lines.push(`        public static let ${name} = Glyph(id: .${name})`);
  }
  lines.push('        public static let all: [Glyph] = [');
  lines.push(`            ${GLYPH_NAMES.join(', ')}`);
  lines.push('        ]');
  lines.push('    }');
  lines.push('}');
  lines.push('');
  lines.push('#if canImport(SwiftUI)');
  lines.push('import SwiftUI');
  lines.push('');
  lines.push('public extension GeneratedTokens.Glyph {');
  lines.push('    /// The outline path, drawn with a 2-point rounded stroke on the 24 grid.');
  lines.push('    var outlinePath: Path {');
  lines.push('        switch id {');
  for (const name of GLYPH_NAMES) {
    lines.push(`        case .${name}: Self.${name}OutlinePath()`);
  }
  lines.push('        }');
  lines.push('    }');
  lines.push('');
  lines.push('    /// The solid form of the glyph on the same 24 grid.');
  lines.push('    var filledPath: Path {');
  lines.push('        switch id {');
  for (const name of GLYPH_NAMES) {
    lines.push(`        case .${name}: Self.${name}FilledPath()`);
  }
  lines.push('        }');
  lines.push('    }');
  for (const name of GLYPH_NAMES) {
    lines.push('');
    lines.push(...renderSwiftPathFunction(`${name}OutlinePath`, GLYPHS[name], 'outline'));
    lines.push('');
    lines.push(...renderSwiftPathFunction(`${name}FilledPath`, GLYPHS[name], 'filled'));
  }
  lines.push('}');
  lines.push('');
  lines.push('private func pt(_ xValue: CGFloat, _ yValue: CGFloat) -> CGPoint {');
  lines.push('    CGPoint(x: xValue, y: yValue)');
  lines.push('}');
  lines.push('#endif');
  lines.push('');
  return lines.join('\n');
}

/** Renders all generated platform files with deterministic content. */
export function renderGeneratedFiles(): readonly GeneratedFile[] {
  return [
    { path: GENERATED_KOTLIN_PATH, content: renderKotlin() },
    { path: GENERATED_SWIFT_PATH, content: renderSwiftTokens() },
    { path: GENERATED_KOTLIN_GLYPHS_PATH, content: renderKotlinGlyphs() },
    { path: GENERATED_SWIFT_FIELDS_PATH, content: renderSwiftFields() },
    { path: GENERATED_SWIFT_GLYPHS_PATH, content: renderSwiftGlyphs() },
  ];
}
