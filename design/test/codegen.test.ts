import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  GENERATED_KOTLIN_GLYPHS_PATH,
  GENERATED_KOTLIN_PATH,
  GENERATED_SWIFT_FIELDS_PATH,
  GENERATED_SWIFT_GLYPHS_PATH,
  GENERATED_SWIFT_PATH,
  parseGlyphPath,
  renderGeneratedFiles,
  SEED_COLOURS,
  springResponse,
} from '../src/index.js';

const root = fileURLToPath(new URL('../..', import.meta.url));

describe('renderGeneratedFiles', () => {
  const files = renderGeneratedFiles();

  it('renders the Kotlin and Swift token files in a fixed order', () => {
    expect(files.map((file) => file.path)).toEqual([
      GENERATED_KOTLIN_PATH,
      GENERATED_SWIFT_PATH,
      GENERATED_KOTLIN_GLYPHS_PATH,
      GENERATED_SWIFT_FIELDS_PATH,
      GENERATED_SWIFT_GLYPHS_PATH,
    ]);
    expect(renderGeneratedFiles()).toEqual(files);
  });

  it('starts each file with a generated, do not edit header', () => {
    for (const file of files) {
      expect(file.content.split('\n')[0]).toMatch(
        /^\/\/ Generated, do not edit\. Source: design\/src\/(?:tokens|glyphs)\.ts, written by npm run tokens\.$/,
      );
      expect(file.content.endsWith('\n')).toBe(true);
    }
  });

  it('keeps every line within 120 columns', () => {
    for (const file of files) {
      const tooLong = file.content
        .split('\n')
        .map((line, index) => ({ line: index + 1, length: line.length }))
        .filter(({ length }) => length > 120);
      expect(tooLong, file.path).toEqual([]);
    }
  });

  it('emits the seeds, schemes, data colours, fields, shape, spacing, type and motion tokens', () => {
    const kotlin = files[0]?.content ?? '';
    const swift = files[1]?.content ?? '';
    expect(kotlin).toContain('public object GeneratedTokens {');
    expect(kotlin).toContain(`BRAND("${SEED_COLOURS.brand}")`);
    expect(kotlin).toContain('EMBER("#B5891B")');
    expect(kotlin).toContain('Seed.BRAND to ColorScheme(');
    expect(kotlin).toContain('public val lightSchemes: Map<Seed, ColorScheme>');
    expect(kotlin).toContain('public val darkSchemes: Map<Seed, ColorScheme>');
    expect(kotlin).toContain('public object HeartRateZones {');
    expect(kotlin).toContain('public object SleepStages {');
    expect(kotlin).toContain('public object Macros {');
    expect(kotlin).toContain('public object Aisles {');
    expect(kotlin).toContain('public val meat_seafood: DataColor');
    expect(kotlin).toContain('public object Fields {');
    expect(kotlin).toContain('public val onField: Long');
    expect(kotlin).toContain('public val scrim: FieldScrim');
    expect(kotlin).toContain('topOpacity = 0f');
    expect(kotlin).toContain('bottomOpacity = 0.35f');
    expect(kotlin).toContain('public object Shape {');
    expect(kotlin).toContain('public val xl: Float = 40f');
    expect(kotlin).toContain('Scallop(lobes = 12, depth = 0.12f)');
    expect(kotlin).toContain('public object Spacing {');
    expect(kotlin).toContain('public val xxxxl: Float = 64f');
    expect(kotlin).toContain('public val screenGutter: Float = 20f');
    expect(kotlin).toContain('public enum class TextWidth {');
    expect(kotlin).toContain('public object TypeScale {');
    expect(kotlin).toContain('public val hero: TypeStyleToken');
    expect(kotlin).toContain('TextWidth.EXPANDED, false');
    expect(kotlin).toContain('public object Motion {');
    expect(kotlin).toContain('SpringToken(0.6f, 400f, 0.3142f)');
    expect(kotlin).toContain('DataColor(light = 0xFF1F5FE0L, dark = 0xFF7FB2FFL)');

    expect(swift).toContain('import Foundation');
    expect(swift).toContain('public enum GeneratedTokens {');
    expect(swift).toContain('case brand');
    expect(swift).toContain('case ember');
    expect(swift).toContain(`case .brand: "${SEED_COLOURS.brand}"`);
    expect(swift).toContain('case .ember: "#B5891B"');
    expect(swift).toContain('public static let lightSchemes: [Seed: ColorScheme]');
    expect(swift).toContain('public static let darkSchemes: [Seed: ColorScheme]');
    expect(swift).toContain('public enum HeartRateZones {');
    expect(swift).toContain('public enum SleepStages {');
    expect(swift).toContain('public enum Macros {');
    expect(swift).toContain('public enum Aisles {');
    expect(swift).toContain('public static let meatSeafood = DataColor');
    expect(swift).toContain('public enum Shape {');
    expect(swift).toContain('public static let xl: CGFloat = 40');
    expect(swift).toContain('Scallop(lobes: 12, depth: 0.12)');
    expect(swift).toContain('public enum Spacing {');
    expect(swift).toContain('public static let xxxxl: CGFloat = 64');
    expect(swift).toContain('public static let screenGutter: CGFloat = 20');
    expect(swift).toContain('public enum TextWidth: String, Sendable {');
    expect(swift).toContain('public enum TypeScale {');
    expect(swift).toContain('public static let hero = TypeStyleToken(');
    expect(swift).toContain('width: .expanded');
    expect(swift).toContain('public enum Motion {');
    expect(swift).toContain('SpringToken(dampingRatio: 0.6, stiffness: 400, response: 0.3142)');
    expect(swift).toContain('DataColor(light: 0xFF1F5FE0, dark: 0xFF7FB2FF)');
  });

  it('emits field and glyph tokens for both platforms', () => {
    const kotlinGlyphs = files[2]?.content ?? '';
    const swiftFields = files[3]?.content ?? '';
    const swiftGlyphs = files[4]?.content ?? '';

    expect(kotlinGlyphs).toContain('public object GeneratedGlyphs {');
    expect(kotlinGlyphs).toContain('public val TodayOutline: ImageVector');
    expect(kotlinGlyphs).toContain('public val AppMarkFilled: ImageVector');
    expect(kotlinGlyphs).toContain('stroke = SolidColor(Color.Black)');
    expect(kotlinGlyphs).toContain('strokeLineWidth = 2f');
    expect(kotlinGlyphs).toContain('strokeLineCap = StrokeCap.Round');
    expect(kotlinGlyphs).toContain('strokeLineJoin = StrokeJoin.Round');
    expect(kotlinGlyphs).toContain('addPathNodes(pathData)');

    expect(swiftFields).toContain('extension GeneratedTokens {');
    expect(swiftFields).toContain('public struct FieldToken: Sendable, Equatable {');
    expect(swiftFields).toContain('public enum Fields {');
    expect(swiftFields).toContain('public static let stride = FieldToken(');
    expect(swiftFields).toContain('public static let scrim = FieldScrim(');
    expect(swiftFields).toContain('topOpacity: 0,');
    expect(swiftFields).toContain('bottomOpacity: 0.35');
    expect(swiftFields).toContain('0xFFFFFFFF');

    expect(swiftGlyphs).toContain('import Foundation');
    expect(swiftGlyphs).toContain('#if canImport(SwiftUI)');
    expect(swiftGlyphs).toContain('import SwiftUI');
    expect(swiftGlyphs).toContain('public extension GeneratedTokens.Glyph {');
    expect(swiftGlyphs).toContain('var outlinePath: Path {');
    expect(swiftGlyphs).toContain('var filledPath: Path {');
    expect(swiftGlyphs).toContain('path.addCurve(to:');
    expect(swiftGlyphs).toContain('path.closeSubpath()');
    expect(swiftGlyphs).toContain(
      'private func pt(_ xValue: CGFloat, _ yValue: CGFloat) -> CGPoint {',
    );
    expect(swiftGlyphs).toContain('public static let appMark = Glyph(id: .appMark)');
    expect(swiftGlyphs).toContain('Self.appMarkFilledPath()');
  });

  it('parses absolute path data and rejects malformed input', () => {
    expect(parseGlyphPath('')).toEqual([]);
    expect(parseGlyphPath('M0 0 Q1 1 2 0 Z')).toEqual([
      { kind: 'M', point: { x: 0, y: 0 } },
      { kind: 'Q', control: { x: 1, y: 1 }, point: { x: 2, y: 0 } },
      { kind: 'Z' },
    ]);
    expect(parseGlyphPath('M1 2 3 4 L5 6')).toEqual([
      { kind: 'M', point: { x: 1, y: 2 } },
      { kind: 'L', point: { x: 3, y: 4 } },
      { kind: 'L', point: { x: 5, y: 6 } },
    ]);
    expect(() => parseGlyphPath('0 0')).toThrow(/before a command/);
    expect(() => parseGlyphPath('M1')).toThrow(/Malformed path data/);
  });

  it('derives the SwiftUI spring response from stiffness', () => {
    expect(springResponse(1400)).toBe(0.1679);
    expect(springResponse(700)).toBe(0.2375);
    expect(springResponse(1600)).toBe(0.1571);
    expect(springResponse(400)).toBe(0.3142);
  });
});

describe('committed generated files', () => {
  it('matches what the generator writes now', () => {
    for (const file of renderGeneratedFiles()) {
      const committed = readFileSync(resolve(root, file.path), 'utf8');
      expect(committed, `${file.path} is stale; run npm run tokens`).toBe(file.content);
    }
  });
});
