import { buildSchemes, type ColorSchemeHex, type SchemesBySeed } from './schemes.js';
import {
  DATA_COLOURS,
  MOTION,
  ROLE_NAMES,
  SEED_COLOURS,
  SEED_NAMES,
  SHAPE,
  SPACING,
  TYPE_SCALE,
  type DataColorToken,
  type SeedName,
  type SpringToken,
} from './tokens.js';

export const GENERATED_KOTLIN_PATH =
  'android/design/src/main/kotlin/nz/fuelstride/design/GeneratedTokens.kt';
export const GENERATED_SWIFT_PATH =
  'ios/FuelstrideKit/Sources/FuelstrideDesign/GeneratedTokens.swift';

export interface GeneratedFile {
  readonly path: string;
  readonly content: string;
}

const GENERATED_HEADER =
  'Generated, do not edit. Source: design/src/tokens.ts, written by npm run tokens.';

const KOTLIN_SEED_NAMES: Record<SeedName, string> = {
  brand: 'BRAND',
  ember: 'EMBER',
  ocean: 'OCEAN',
  violet: 'VIOLET',
  rose: 'ROSE',
  gold: 'GOLD',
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

function renderKotlinSchemes(schemes: SchemesBySeed, dark: boolean): string[] {
  const lines: string[] = [];
  const property = dark ? 'darkSchemes' : 'lightSchemes';
  lines.push(`    public val ${property}: Map<Seed, ColorScheme> = mapOf(`);
  SEED_NAMES.forEach((seed, index) => {
    const scheme = schemes[seed][dark ? 'dark' : 'light'];
    lines.push(`        Seed.${KOTLIN_SEED_NAMES[seed]} to ColorScheme(`);
    lines.push(
      ...wrapList(
        ROLE_NAMES.map((role) => `${role} = ${kotlinArgb(scheme[role])}`),
        '            ',
        MAX_LINE_LENGTH,
      ),
    );
    lines.push(`        )${index < SEED_NAMES.length - 1 ? ',' : ''}`);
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
  ];
  const lines: string[] = [];
  lines.push('    public data class DataColor(public val light: Long, public val dark: Long)');
  lines.push('');
  lines.push('    public object DataColors {');
  dataSets.forEach(([name, values], setIndex) => {
    lines.push(`        public object ${name} {`);
    for (const [colorName, color] of Object.entries(values)) {
      lines.push(
        `            public val ${colorName}: DataColor = DataColor(light = ${kotlinArgb(color.light)}, dark = ${kotlinArgb(color.dark)})`,
      );
    }
    lines.push('        }');
    if (setIndex < dataSets.length - 1) {
      lines.push('');
    }
  });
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
  SEED_NAMES.forEach((seed, index) => {
    lines.push(
      `        ${KOTLIN_SEED_NAMES[seed]}("${SEED_COLOURS[seed]}")${index < SEED_NAMES.length - 1 ? ',' : ''}`,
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

  lines.push('    public object Shape {');
  for (const [name, value] of Object.entries(SHAPE)) {
    lines.push(`        public val ${name}: Float = ${kotlinFloat(value)}`);
  }
  lines.push('    }');
  lines.push('');

  lines.push('    public object Spacing {');
  for (const [name, value] of Object.entries(SPACING)) {
    lines.push(`        public val ${name}: Float = ${kotlinFloat(value)}`);
  }
  lines.push('    }');
  lines.push('');

  lines.push('    public data class TypeStyleToken(');
  lines.push('        public val size: Float,');
  lines.push('        public val lineHeight: Float,');
  lines.push('        public val letterSpacing: Float,');
  lines.push('        public val weight: Int');
  lines.push('    )');
  lines.push('');
  lines.push('    public object TypeScale {');
  for (const [name, style] of Object.entries(TYPE_SCALE)) {
    lines.push(
      `        public val ${name}: TypeStyleToken = TypeStyleToken(${kotlinFloat(style.size)}, ${kotlinFloat(style.lineHeight)}, ${kotlinFloat(style.letterSpacing)}, ${String(style.weight)})`,
    );
  }
  lines.push('    }');
  lines.push('');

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
  return lines.join('\n');
}

function renderSwiftSchemes(schemes: SchemesBySeed, dark: boolean): string[] {
  const lines: string[] = [];
  const property = dark ? 'darkSchemes' : 'lightSchemes';
  lines.push(`    public static let ${property}: [Seed: ColorScheme] = [`);
  SEED_NAMES.forEach((seed, index) => {
    const scheme: ColorSchemeHex = schemes[seed][dark ? 'dark' : 'light'];
    lines.push(`        .${seed}: ColorScheme([`);
    lines.push(
      ...wrapList(
        ROLE_NAMES.map((role) => swiftArgb(scheme[role])),
        '            ',
        MAX_LINE_LENGTH,
      ),
    );
    lines.push(`        ])${index < SEED_NAMES.length - 1 ? ',' : ''}`);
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
  ];
  const lines: string[] = [];
  lines.push('    public struct DataColor: Sendable, Equatable {');
  lines.push('        public let light: UInt32');
  lines.push('        public let dark: UInt32');
  lines.push('    }');
  lines.push('');
  lines.push('    public enum DataColors {');
  dataSets.forEach(([name, values], setIndex) => {
    lines.push(`        public enum ${name} {`);
    for (const [colorName, color] of Object.entries(values)) {
      lines.push(
        `            public static let ${colorName} = DataColor(light: ${swiftArgb(color.light)}, dark: ${swiftArgb(color.dark)})`,
      );
    }
    lines.push('        }');
    if (setIndex < dataSets.length - 1) {
      lines.push('');
    }
  });
  lines.push('    }');
  lines.push('');
  return lines;
}

function renderSwift(): string {
  const schemes = buildSchemes();
  const lines: string[] = [
    `// ${GENERATED_HEADER}`,
    '',
    'import Foundation',
    '',
    'public enum GeneratedTokens {',
  ];
  lines.push('    public enum Seed: String, CaseIterable, Sendable {');
  for (const seed of SEED_NAMES) {
    lines.push(`        case ${seed} = "${seed}"`);
  }
  lines.push('');
  lines.push('        public var hex: String {');
  lines.push('            switch self {');
  for (const seed of SEED_NAMES) {
    lines.push(`            case .${seed}: "${SEED_COLOURS[seed]}"`);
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

  lines.push('    public enum Shape {');
  for (const [name, value] of Object.entries(SHAPE)) {
    lines.push(`        public static let ${name}: CGFloat = ${formatNumber(value)}`);
  }
  lines.push('    }');
  lines.push('');

  lines.push('    public enum Spacing {');
  for (const [name, value] of Object.entries(SPACING)) {
    lines.push(`        public static let ${name}: CGFloat = ${formatNumber(value)}`);
  }
  lines.push('    }');
  lines.push('');

  lines.push('    public struct TypeStyleToken: Sendable, Equatable {');
  lines.push('        public let size: CGFloat');
  lines.push('        public let lineHeight: CGFloat');
  lines.push('        public let letterSpacing: CGFloat');
  lines.push('        public let weight: Int');
  lines.push('    }');
  lines.push('');
  lines.push('    public enum TypeScale {');
  for (const [name, style] of Object.entries(TYPE_SCALE)) {
    lines.push(
      `        public static let ${name} = TypeStyleToken(size: ${formatNumber(style.size)}, lineHeight: ${formatNumber(style.lineHeight)}, letterSpacing: ${formatNumber(style.letterSpacing)}, weight: ${String(style.weight)})`,
    );
  }
  lines.push('    }');
  lines.push('');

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

/** Renders both generated files with deterministic content. */
export function renderGeneratedFiles(): readonly GeneratedFile[] {
  return [
    { path: GENERATED_KOTLIN_PATH, content: renderKotlin() },
    { path: GENERATED_SWIFT_PATH, content: renderSwift() },
  ];
}
