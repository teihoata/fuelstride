import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  GENERATED_KOTLIN_PATH,
  GENERATED_SWIFT_PATH,
  renderGeneratedFiles,
  SEED_COLOURS,
  springResponse,
} from '../src/index.js';

const root = fileURLToPath(new URL('../..', import.meta.url));

describe('renderGeneratedFiles', () => {
  const files = renderGeneratedFiles();

  it('renders the Kotlin and Swift files in a fixed order', () => {
    expect(files.map((file) => file.path)).toEqual([GENERATED_KOTLIN_PATH, GENERATED_SWIFT_PATH]);
    expect(renderGeneratedFiles()).toEqual(files);
  });

  it('starts each file with a generated, do not edit header', () => {
    for (const file of files) {
      expect(file.content.split('\n')[0]).toBe(
        '// Generated, do not edit. Source: design/src/tokens.ts, written by npm run tokens.',
      );
      expect(file.content.endsWith('\n')).toBe(true);
    }
  });

  it('keeps every line within the platform linters’ 120-column limit', () => {
    for (const file of files) {
      const tooLong = file.content
        .split('\n')
        .map((line, index) => ({ line: index + 1, length: line.length }))
        .filter(({ length }) => length > 120);
      expect(tooLong, file.path).toEqual([]);
    }
  });

  it('emits the seeds, schemes, data colours, shape, spacing, type and motion tokens', () => {
    const kotlin = files[0]?.content ?? '';
    const swift = files[1]?.content ?? '';
    expect(kotlin).toContain('public object GeneratedTokens {');
    expect(kotlin).toContain(`BRAND("${SEED_COLOURS.brand}")`);
    expect(kotlin).toContain('Seed.BRAND to ColorScheme(');
    expect(kotlin).toContain('public val lightSchemes: Map<Seed, ColorScheme>');
    expect(kotlin).toContain('public val darkSchemes: Map<Seed, ColorScheme>');
    expect(kotlin).toContain('public object HeartRateZones {');
    expect(kotlin).toContain('public object SleepStages {');
    expect(kotlin).toContain('public object Macros {');
    expect(kotlin).toContain('public object Shape {');
    expect(kotlin).toContain('public object Spacing {');
    expect(kotlin).toContain('public object TypeScale {');
    expect(kotlin).toContain('public object Motion {');
    expect(kotlin).toContain('SpringToken(0.9f, 1400f, 0.1679f)');
    expect(kotlin).toContain('DataColor(light = 0xFF2F6BD8L, dark = 0xFF8AB4FFL)');

    expect(swift).toContain('import Foundation');
    expect(swift).toContain('public enum GeneratedTokens {');
    expect(swift).toContain('case brand = "brand"');
    expect(swift).toContain(`case .brand: "${SEED_COLOURS.brand}"`);
    expect(swift).toContain('public static let lightSchemes: [Seed: ColorScheme]');
    expect(swift).toContain('public static let darkSchemes: [Seed: ColorScheme]');
    expect(swift).toContain('public enum HeartRateZones {');
    expect(swift).toContain('public enum SleepStages {');
    expect(swift).toContain('public enum Macros {');
    expect(swift).toContain('public enum Shape {');
    expect(swift).toContain('public enum Spacing {');
    expect(swift).toContain('public enum TypeScale {');
    expect(swift).toContain('public enum Motion {');
    expect(swift).toContain('SpringToken(dampingRatio: 0.9, stiffness: 1400, response: 0.1679)');
    expect(swift).toContain('DataColor(light: 0xFF2F6BD8, dark: 0xFF8AB4FF)');
  });

  it('derives the SwiftUI spring response from stiffness', () => {
    expect(springResponse(1400)).toBe(0.1679);
    expect(springResponse(700)).toBe(0.2375);
    expect(springResponse(1600)).toBe(0.1571);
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
