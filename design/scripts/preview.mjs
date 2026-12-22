// Renders the design-token preview sheets in docs/design/preview from the built tokens.
// Run from the repo root with `npm run tokens:preview`.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Resvg } from '@resvg/resvg-js';

import {
  buildSchemes,
  DATA_COLOURS,
  FIELD_NAMES,
  FIELD_SCRIM,
  FIELDS,
  FIXED_SEEDS,
  GLYPHS,
  GLYPH_NAMES,
  ROLE_NAMES,
  SEED_COLOURS,
  TYPE_SCALE,
} from '../dist/index.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = resolve(root, 'docs/design/preview');
mkdirSync(outDir, { recursive: true });

const fontCandidates = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf',
].filter((path) => existsSync(path));
const renderOptions = {
  font: {
    fontFiles: fontCandidates,
    loadSystemFonts: fontCandidates.length === 0,
    defaultFontFamily: 'DejaVu Sans',
  },
};

const FONT = 'DejaVu Sans, sans-serif';

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function text(value, x, y, attrs = '') {
  return `<text x="${x}" y="${y}" font-family="${FONT}" ${attrs}>${escapeXml(value)}</text>`;
}

function swatch(x, y, width, height, fill, radius = 0, extra = '') {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}" ${extra}/>`;
}

function render(name, width, height, body, background) {
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    background ? swatch(0, 0, width, height, background) : '',
    body,
    '</svg>',
  ].join('\n');
  const png = new Resvg(svg, renderOptions).render().asPng();
  const file = resolve(outDir, `${name}.png`);
  writeFileSync(file, png);
  console.log(`preview: wrote docs/design/preview/${name}.png`);
}

function wrapLabel(label) {
  return escapeXml(label.replaceAll('_', ' '));
}

const schemes = buildSchemes();

// ---------------------------------------------------------------------------
// Schemes: every role for the brand seed, plus the three energy families.
// ---------------------------------------------------------------------------
function renderSchemeSheet(dark) {
  const mode = dark ? 'dark' : 'light';
  const scheme = schemes.brand[mode];
  const width = 1400;
  const margin = 56;
  const cols = 5;
  const gap = 16;
  const cellWidth = (width - margin * 2 - gap * (cols - 1)) / cols;
  const rolesRows = Math.ceil(ROLE_NAMES.length / cols);
  const familyTop = 190;
  const familyHeight = 246;
  const rolesTop = familyTop + familyHeight + 72;
  const cellHeight = 126;
  const height = rolesTop + rolesRows * cellHeight + margin;

  const parts = [];
  parts.push(
    text(
      'FUELSTRIDE TOKENS V2',
      margin,
      66,
      `font-size="12" font-weight="700" letter-spacing="3.2" fill="${scheme.onSurfaceVariant}"`,
    ),
  );
  parts.push(
    text(
      `${dark ? 'Dark' : 'Light'} scheme · brand seed`,
      margin,
      118,
      `font-size="42" font-weight="800" fill="${scheme.onSurface}"`,
    ),
  );
  parts.push(
    text(
      `Stride ${SEED_COLOURS.brand}   ·   Dusk ${FIXED_SEEDS.dusk}   ·   Fuel ${FIXED_SEEDS.fuel}`,
      margin,
      152,
      `font-size="14" fill="${scheme.onSurfaceVariant}"`,
    ),
  );

  const families = [
    {
      name: 'Stride',
      role: 'primary family',
      seed: SEED_COLOURS.brand,
      roles: ['primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer'],
    },
    {
      name: 'Dusk',
      role: 'secondary family',
      seed: FIXED_SEEDS.dusk,
      roles: ['secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer'],
    },
    {
      name: 'Fuel',
      role: 'tertiary family',
      seed: FIXED_SEEDS.fuel,
      roles: ['tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer'],
    },
  ];
  const familyGap = 20;
  const familyWidth = (width - margin * 2 - familyGap * 2) / 3;
  families.forEach((family, index) => {
    const x = margin + index * (familyWidth + familyGap);
    parts.push(
      swatch(
        x,
        familyTop,
        familyWidth,
        familyHeight,
        scheme.surfaceContainerLow,
        28,
        `stroke="${scheme.outlineVariant}" stroke-width="1"`,
      ),
    );
    parts.push(swatch(x + 20, familyTop + 20, 14, 14, family.seed, 7));
    parts.push(
      text(
        `${family.name} · ${family.role}`,
        x + 44,
        familyTop + 33,
        `font-size="17" font-weight="700" fill="${scheme.onSurface}"`,
      ),
    );
    parts.push(
      text(
        family.seed,
        x + familyWidth - 20,
        familyTop + 33,
        `font-size="12" fill="${scheme.onSurfaceVariant}" text-anchor="end"`,
      ),
    );
    const innerX = x + 20;
    const innerWidth = familyWidth - 40;
    const swatchGap = 10;
    const swatchWidth = (innerWidth - swatchGap) / 2;
    family.roles.forEach((role, roleIndex) => {
      const row = Math.floor(roleIndex / 2);
      const col = roleIndex % 2;
      const sx = innerX + col * (swatchWidth + swatchGap);
      const sy = familyTop + 56 + row * 92;
      parts.push(
        swatch(
          sx,
          sy,
          swatchWidth,
          56,
          scheme[role],
          16,
          `stroke="${scheme.outlineVariant}" stroke-width="1"`,
        ),
      );
      parts.push(text(role, sx + 10, sy + 76, `font-size="11" fill="${scheme.onSurfaceVariant}"`));
    });
  });

  parts.push(
    text(
      'Every role · brand seed',
      margin,
      familyTop + familyHeight + 48,
      `font-size="20" font-weight="700" fill="${scheme.onSurface}"`,
    ),
  );
  ROLE_NAMES.forEach((role, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = margin + col * (cellWidth + gap);
    const y = rolesTop + row * cellHeight;
    parts.push(
      swatch(
        x,
        y,
        cellWidth,
        64,
        scheme[role],
        16,
        `stroke="${scheme.outlineVariant}" stroke-width="1"`,
      ),
    );
    parts.push(
      text(role, x, y + 86, `font-size="13" font-weight="600" fill="${scheme.onSurface}"`),
    );
    parts.push(
      text(
        scheme[role],
        x,
        y + 104,
        `font-size="11" letter-spacing="0.6" fill="${scheme.onSurfaceVariant}"`,
      ),
    );
  });

  render(`schemes-${mode}`, width, height, parts.join('\n'), scheme.surface);
}

renderSchemeSheet(false);
renderSchemeSheet(true);

// ---------------------------------------------------------------------------
// Fields: each energy gradient as a large panel with onField text.
// ---------------------------------------------------------------------------
function renderFieldsSheet() {
  const width = 1400;
  const margin = 56;
  const gap = 20;
  const panelWidth = (width - margin * 2 - 56 - gap * 3) / 4;
  const panelHeight = 270;
  const samples = {
    stride: 'Train. Then recover.',
    fuel: 'Hard day. Eat for it.',
    dusk: 'Rest. You earned it.',
    dawn: 'Stride meets fuel.',
  };
  const methods = {
    stride: 'deep green → electric green → lime lick',
    fuel: 'deep red → ember → gold lick',
    dusk: 'indigo → violet → rose lick',
    dawn: 'deep green → warm middle → fuel',
  };
  const sectionHeight = 86 + panelHeight + 60;
  const height = margin + 92 + sectionHeight * 2 + 20;
  const parts = [];
  parts.push(
    text(
      'ENERGY FIELDS',
      margin,
      64,
      `font-size="12" font-weight="700" letter-spacing="3.2" fill="#B9C4BC"`,
    ),
  );
  parts.push(
    text(
      'Living gradients behind hero areas',
      margin,
      108,
      `font-size="38" font-weight="800" fill="#E2E8E3"`,
    ),
  );

  ['light', 'dark'].forEach((mode, modeIndex) => {
    const scheme = schemes.brand[mode];
    const top = 140 + modeIndex * sectionHeight;
    parts.push(
      swatch(
        margin,
        top,
        width - margin * 2,
        sectionHeight - 20,
        scheme.surface,
        32,
        `stroke="${scheme.outlineVariant}" stroke-width="1"`,
      ),
    );
    parts.push(
      text(
        `${mode === 'light' ? 'Light' : 'Dark'} schemes`,
        margin + 28,
        top + 40,
        `font-size="18" font-weight="700" fill="${scheme.onSurface}"`,
      ),
    );
    parts.push(
      text(
        `onField ${FIELDS.stride.onField} · small text on deep + mid · smooth scrim 0 → ${Math.round(FIELD_SCRIM.bottomOpacity * 100)}%`,
        width - margin - 28,
        top + 40,
        `font-size="12" fill="${scheme.onSurfaceVariant}" text-anchor="end"`,
      ),
    );

    FIELD_NAMES.forEach((fieldName, index) => {
      const field = FIELDS[fieldName];
      const [deep, mid, vivid, highlight] = field[mode];
      const x = margin + 28 + index * (panelWidth + gap);
      const y = top + 62;
      const baseId = `field-base-${mode}-${fieldName}`;
      const highlightId = `field-highlight-${mode}-${fieldName}`;
      const scrimId = `field-scrim-${mode}-${fieldName}`;
      const clipId = `clip-${mode}-${fieldName}`;
      parts.push(
        `<defs>` +
          `<linearGradient id="${baseId}" x1="0" y1="1" x2="1" y2="0">` +
          `<stop offset="0" stop-color="${deep}"/>` +
          `<stop offset="0.44" stop-color="${mid}"/>` +
          `<stop offset="0.8" stop-color="${vivid}"/>` +
          `<stop offset="1" stop-color="${vivid}"/>` +
          '</linearGradient>' +
          `<radialGradient id="${highlightId}" gradientUnits="userSpaceOnUse" cx="${x + panelWidth}" cy="${y}" r="${panelWidth * 0.5}">` +
          `<stop offset="0" stop-color="${highlight}" stop-opacity="0.95"/>` +
          `<stop offset="0.5" stop-color="${highlight}" stop-opacity="0.45"/>` +
          `<stop offset="1" stop-color="${highlight}" stop-opacity="0"/>` +
          '</radialGradient>' +
          `<linearGradient id="${scrimId}" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0" stop-color="${FIELD_SCRIM.color}" stop-opacity="${FIELD_SCRIM.topOpacity}"/>` +
          `<stop offset="1" stop-color="${FIELD_SCRIM.color}" stop-opacity="${FIELD_SCRIM.bottomOpacity}"/>` +
          '</linearGradient>' +
          `<clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${panelWidth}" height="${panelHeight}" rx="28"/></clipPath></defs>`,
      );
      parts.push(
        `<g clip-path="url(#${clipId})">` +
          swatch(x, y, panelWidth, panelHeight, `url(#${baseId})`) +
          swatch(x, y, panelWidth, panelHeight, `url(#${highlightId})`) +
          swatch(x, y + panelHeight * 0.38, panelWidth, panelHeight * 0.62, `url(#${scrimId})`) +
          '</g>',
      );
      parts.push(
        text(
          `FIELD.${fieldName.toUpperCase()}`,
          x + 20,
          y + 30,
          `font-size="11" font-weight="700" letter-spacing="2" fill="${field.onField}"`,
        ),
      );
      parts.push(
        text(
          samples[fieldName],
          x + 20,
          y + panelHeight - 26,
          `font-size="21" font-weight="800" fill="${field.onField}"`,
        ),
      );
      parts.push(
        text(
          methods[fieldName],
          x,
          y + panelHeight + 24,
          `font-size="11" fill="${scheme.onSurfaceVariant}"`,
        ),
      );
    });
  });

  render('fields', width, height, parts.join('\n'), schemes.brand.dark.surface);
}

renderFieldsSheet();

// ---------------------------------------------------------------------------
// Data colours: zones, sleep, macros and aisles on every surface container.
// ---------------------------------------------------------------------------
function renderDataSheet() {
  const width = 1440;
  const margin = 48;
  const sectionPadding = 28;
  const surfaceRoles = [
    'surface',
    'surfaceContainerLowest',
    'surfaceContainerLow',
    'surfaceContainer',
    'surfaceContainerHigh',
    'surfaceContainerHighest',
  ];
  const groups = [
    { title: 'Heart-rate zones', key: 'heartRateZones' },
    { title: 'Sleep stages', key: 'sleepStages' },
    { title: 'Macros', key: 'macros' },
    { title: 'Aisles', key: 'aisles' },
  ];
  const groupGap = 14;
  const innerWidth = width - margin * 2 - sectionPadding * 2;
  const groupHeight = 182;
  const sectionHeight = 74 + groups.length * groupHeight + (groups.length - 1) * groupGap + 12;
  const height = margin + 84 + sectionHeight * 2 + 24;
  const parts = [];
  parts.push(
    text(
      'DATA COLOURS',
      margin,
      62,
      `font-size="12" font-weight="700" letter-spacing="3.2" fill="#B9C4BC"`,
    ),
  );
  parts.push(
    text(
      'Fixed, vivid tones on every surface container',
      margin,
      104,
      `font-size="36" font-weight="800" fill="#E2E8E3"`,
    ),
  );

  ['light', 'dark'].forEach((mode, modeIndex) => {
    const scheme = schemes.brand[mode];
    const top = 132 + modeIndex * sectionHeight;
    parts.push(
      swatch(
        margin,
        top,
        width - margin * 2,
        sectionHeight - 16,
        scheme.surface,
        32,
        `stroke="${scheme.outlineVariant}" stroke-width="1"`,
      ),
    );
    parts.push(
      text(
        `${mode === 'light' ? 'Light' : 'Dark'} · tested at 3:1 on each surface`,
        margin + sectionPadding,
        top + 42,
        `font-size="18" font-weight="700" fill="${scheme.onSurface}"`,
      ),
    );

    groups.forEach((group, groupIndex) => {
      const values = DATA_COLOURS[group.key];
      const names = Object.keys(values);
      const x = margin + sectionPadding;
      const y = top + 62 + groupIndex * (groupHeight + groupGap);
      parts.push(
        swatch(
          x,
          y,
          innerWidth,
          groupHeight,
          scheme.surfaceContainer,
          24,
          `stroke="${scheme.outlineVariant}" stroke-width="1"`,
        ),
      );
      parts.push(
        text(
          group.title,
          x + 20,
          y + 32,
          `font-size="16" font-weight="700" fill="${scheme.onSurface}"`,
        ),
      );
      const swatchAreaX = x + 20;
      const swatchAreaWidth = innerWidth - 40;
      const swatchGap = 8;
      const swatchWidth = (swatchAreaWidth - swatchGap * (names.length - 1)) / names.length;
      names.forEach((name, index) => {
        const sx = swatchAreaX + index * (swatchWidth + swatchGap);
        const sy = y + 46;
        parts.push(swatch(sx, sy, swatchWidth, 42, values[name][mode], 12));
        parts.push(
          text(
            wrapLabel(name),
            sx + swatchWidth / 2,
            sy + 62,
            `font-size="11" fill="${scheme.onSurface}" text-anchor="middle"`,
          ),
        );
      });
      const stripY = y + 118;
      const stripGap = 8;
      const stripWidth =
        (swatchAreaWidth - stripGap * (surfaceRoles.length - 1)) / surfaceRoles.length;
      surfaceRoles.forEach((role, roleIndex) => {
        const rx = swatchAreaX + roleIndex * (stripWidth + stripGap);
        parts.push(
          swatch(
            rx,
            stripY,
            stripWidth,
            46,
            scheme[role],
            10,
            `stroke="${scheme.outlineVariant}" stroke-width="1"`,
          ),
        );
        parts.push(
          text(
            role.replace('surfaceContainer', 'container'),
            rx + 8,
            stripY + 13,
            `font-size="8.5" fill="${scheme.onSurfaceVariant}"`,
          ),
        );
        names.forEach((name, dotIndex) => {
          const dotGap = 4;
          const dotRadius = Math.min(
            5.3,
            (stripWidth - 16 - dotGap * (names.length - 1)) / (names.length * 2),
          );
          const dotX = rx + 8 + dotRadius + dotIndex * (dotRadius * 2 + dotGap);
          parts.push(
            `<circle cx="${dotX}" cy="${stripY + 30}" r="${dotRadius}" fill="${values[name][mode]}"/>`,
          );
        });
      });
    });
  });

  render('data', width, height, parts.join('\n'), schemes.brand.dark.surface);
}

renderDataSheet();

// ---------------------------------------------------------------------------
// Type: every generated style, with a hero number and its unit.
// ---------------------------------------------------------------------------
function renderTypeSheet() {
  const width = 1320;
  const margin = 56;
  const labelWidth = 280;
  const scheme = schemes.brand.light;
  const rows = Object.entries(TYPE_SCALE);
  const rowHeights = rows.map(([, style]) => Math.max(style.size * 1.18, 42) + 34);
  const heroHeight = 342;
  const height =
    margin + 90 + heroHeight + 28 + 28 + rowHeights.reduce((sum, value) => sum + value, 0) + margin;
  const parts = [];
  parts.push(
    text(
      'TYPE SCALE',
      margin,
      56,
      `font-size="12" font-weight="700" letter-spacing="3.2" fill="${scheme.onSurfaceVariant}"`,
    ),
  );
  parts.push(
    text(
      'Loud numbers, spoken headlines',
      margin,
      98,
      `font-size="34" font-weight="800" fill="${scheme.onSurface}"`,
    ),
  );

  // Hero banner on the Fuel field, where a hard day belongs.
  const field = FIELDS.fuel;
  const [deep, mid, vivid, highlight] = field.light;
  const bannerX = margin;
  const bannerWidth = width - margin * 2;
  const bannerY = 128;
  const baseId = 'type-hero-base';
  const highlightId = 'type-hero-highlight';
  const scrimId = 'type-hero-scrim';
  parts.push(
    `<defs>` +
      `<linearGradient id="${baseId}" x1="0" y1="1" x2="1" y2="0">` +
      `<stop offset="0" stop-color="${deep}"/>` +
      `<stop offset="0.44" stop-color="${mid}"/>` +
      `<stop offset="0.8" stop-color="${vivid}"/>` +
      `<stop offset="1" stop-color="${vivid}"/>` +
      '</linearGradient>' +
      `<radialGradient id="${highlightId}" gradientUnits="userSpaceOnUse" cx="${bannerX + bannerWidth}" cy="${bannerY}" r="${bannerWidth * 0.36}">` +
      `<stop offset="0" stop-color="${highlight}" stop-opacity="0.95"/>` +
      `<stop offset="0.5" stop-color="${highlight}" stop-opacity="0.45"/>` +
      `<stop offset="1" stop-color="${highlight}" stop-opacity="0"/>` +
      '</radialGradient>' +
      `<linearGradient id="${scrimId}" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="${FIELD_SCRIM.color}" stop-opacity="${FIELD_SCRIM.topOpacity}"/>` +
      `<stop offset="1" stop-color="${FIELD_SCRIM.color}" stop-opacity="${FIELD_SCRIM.bottomOpacity}"/>` +
      '</linearGradient>' +
      `<clipPath id="type-hero-clip"><rect x="${bannerX}" y="${bannerY}" width="${bannerWidth}" height="${heroHeight}" rx="40"/></clipPath></defs>`,
  );
  parts.push(
    `<g clip-path="url(#type-hero-clip)">` +
      swatch(bannerX, bannerY, bannerWidth, heroHeight, `url(#${baseId})`) +
      swatch(bannerX, bannerY, bannerWidth, heroHeight, `url(#${highlightId})`) +
      swatch(bannerX, bannerY, bannerWidth, heroHeight, `url(#${scrimId})`) +
      '</g>',
  );
  parts.push(
    text(
      'TARGET · TODAY',
      margin + 36,
      bannerY + 48,
      `font-size="12" font-weight="700" letter-spacing="0.96" fill="${field.onField}"`,
    ),
  );
  parts.push(
    text(
      '12,480',
      margin + 32,
      bannerY + 178,
      `font-size="96" font-weight="800" fill="${field.onField}"`,
    ),
  );
  const heroWidth = [...'12,480'].reduce((sum, character) => {
    if (character === ',') return sum + 96 * 0.32 * 1.1;
    return sum + 96 * 0.7 * 1.1;
  }, 0);
  parts.push(
    text(
      'kJ',
      margin + 32 + heroWidth + 12,
      bannerY + 168,
      `font-size="16" font-weight="600" fill="${field.onField}"`,
    ),
  );
  parts.push(
    text(
      'Hard day. Eat for it.',
      margin + 36,
      bannerY + 254,
      `font-size="40" font-weight="800" fill="${field.onField}"`,
    ),
  );
  parts.push(
    text(
      'hero 96/92 · 800 · expanded   +   titleMedium unit',
      bannerX + bannerWidth - 36,
      bannerY + heroHeight - 24,
      `font-size="12" fill="${field.onField}" text-anchor="end"`,
    ),
  );

  let y = bannerY + heroHeight + 28;
  parts.push(
    text(
      'Every generated style',
      margin + 8,
      y + 18,
      `font-size="18" font-weight="700" fill="${scheme.onSurface}"`,
    ),
  );
  y += 36;

  const samples = {
    displayLarge: 'Two energies.',
    displayMedium: 'Two energies.',
    displaySmall: 'Two energies.',
    headlineLarge: 'Build week three',
    headlineMedium: 'Easy day, keep it easy',
    headlineSmall: 'Porridge with berries',
    titleLarge: 'Today’s plan',
    titleMedium: '12,480 kJ',
    titleSmall: 'Next meal',
    bodyLarge: 'A short, specific line of body text for the app.',
    bodyMedium: 'A short, specific line of body text for the app.',
    bodySmall: 'A short, specific line of body text for the app.',
    labelLarge: 'Open the plan',
    labelMedium: 'Readiness',
    labelSmall: 'Last synced 08:42',
    hero: '86',
    heroSmall: '12,480',
    statement: 'Hard day. Eat for it.',
    eyebrow: 'TODAY · READINESS',
  };
  const units = { hero: 'READINESS', heroSmall: 'kJ' };

  rows.forEach(([name, style], index) => {
    const rowHeight = rowHeights[index];
    const sample = samples[name];
    const sampleText = style.uppercase ? sample.toUpperCase() : sample;
    const weight = style.weight >= 700 ? 700 : style.weight >= 600 ? 600 : 400;
    const expandedScale = style.width === 'expanded' ? 1.1 : 1;
    const baseline = y + Math.max(style.lineHeight * 0.92, 32);
    parts.push(
      text(name, margin, y + 22, `font-size="13" font-weight="700" fill="${scheme.onSurface}"`),
    );
    parts.push(
      text(
        `${style.size} / ${style.lineHeight} · ${style.weight} · ${style.width}${style.uppercase ? ' · caps' : ''}`,
        margin,
        y + 40,
        `font-size="10.5" fill="${scheme.onSurfaceVariant}"`,
      ),
    );
    parts.push(
      `<g transform="translate(${margin + labelWidth} ${baseline}) scale(${expandedScale} 1)">` +
        text(
          sampleText,
          0,
          0,
          `font-size="${style.size}" font-weight="${weight}" letter-spacing="${style.letterSpacing}" fill="${scheme.onSurface}"`,
        ) +
        '</g>',
    );
    if (units[name]) {
      const sampleWidth =
        [...sample].reduce((sum, character) => {
          if (character === ',') return sum + style.size * 0.32;
          if (character >= '0' && character <= '9') return sum + style.size * 0.7;
          return sum + style.size * 0.62;
        }, 0) * expandedScale;
      parts.push(
        text(
          units[name],
          margin + labelWidth + sampleWidth + 14,
          y + Math.max(style.lineHeight * 0.92, 32) - 8,
          `font-size="16" font-weight="600" fill="${scheme.onSurfaceVariant}"`,
        ),
      );
    }
    parts.push(
      `<line x1="${margin}" y1="${y + rowHeight - 14}" x2="${width - margin}" y2="${y + rowHeight - 14}" stroke="${scheme.outlineVariant}" stroke-width="1"/>`,
    );
    y += rowHeight;
  });

  render('type', width, height, parts.join('\n'), scheme.surface);
}

renderTypeSheet();

// ---------------------------------------------------------------------------
// Glyphs: every tab glyph and the app mark, outline and filled, on ink and paper.
// ---------------------------------------------------------------------------
function renderGlyphsSheet() {
  const width = 1400;
  const margin = 56;
  const sectionHeight = 332;
  const height = margin + 82 + sectionHeight * 2 + 24;
  const parts = [];
  parts.push(
    text(
      'TAB GLYPHS + APP MARK',
      margin,
      60,
      `font-size="12" font-weight="700" letter-spacing="3.2" fill="#B9C4BC"`,
    ),
  );
  parts.push(
    text(
      'Outline and filled on a 24 grid · 2 pt rounded strokes',
      margin,
      102,
      `font-size="34" font-weight="800" fill="#E2E8E3"`,
    ),
  );

  ['dark', 'light'].forEach((mode, modeIndex) => {
    const scheme = schemes.brand[mode];
    const background = mode === 'dark' ? scheme.surface : schemes.brand.light.surface;
    const foreground = mode === 'dark' ? scheme.onSurface : schemes.brand.light.onSurface;
    const muted = mode === 'dark' ? scheme.onSurfaceVariant : schemes.brand.light.onSurfaceVariant;
    const top = 132 + modeIndex * sectionHeight;
    parts.push(
      swatch(
        margin,
        top,
        width - margin * 2,
        sectionHeight - 20,
        background,
        32,
        `stroke="${scheme.outlineVariant}" stroke-width="1"`,
      ),
    );
    parts.push(
      text(
        mode === 'dark' ? 'On ink' : 'On paper',
        margin + 28,
        top + 36,
        `font-size="17" font-weight="700" fill="${foreground}"`,
      ),
    );
    const columns = GLYPH_NAMES.length;
    const columnGap = 16;
    const columnWidth = (width - margin * 2 - 56 - columnGap * (columns - 1)) / columns;
    GLYPH_NAMES.forEach((name, index) => {
      const glyph = GLYPHS[name];
      const x = margin + 28 + index * (columnWidth + columnGap);
      const y = top + 56;
      parts.push(
        text(
          glyph.label,
          x + columnWidth / 2,
          y + 4,
          `font-size="13" font-weight="700" fill="${foreground}" text-anchor="middle"`,
        ),
      );
      const draw = (size, offsetX, offsetY, form) => {
        const pathData = glyph[form].join(' ');
        const style =
          form === 'outline'
            ? `fill="none" stroke="${foreground}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`
            : `fill="${foreground}"`;
        return `<svg x="${offsetX}" y="${offsetY}" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${pathData}" ${style}/></svg>`;
      };
      const bigGap = 10;
      const pairWidth = 96 * 2 + bigGap;
      const startX = x + (columnWidth - pairWidth) / 2;
      parts.push(draw(96, startX, y + 18, 'outline'));
      parts.push(draw(96, startX + 96 + bigGap, y + 18, 'filled'));
      parts.push(
        text(
          '96 outline',
          startX + 48,
          y + 132,
          `font-size="10" fill="${muted}" text-anchor="middle"`,
        ),
      );
      parts.push(
        text(
          '96 filled',
          startX + 96 + bigGap + 48,
          y + 132,
          `font-size="10" fill="${muted}" text-anchor="middle"`,
        ),
      );
      const smallY = y + 158;
      parts.push(draw(24, x + 22, smallY, 'outline'));
      parts.push(draw(24, x + 58, smallY, 'filled'));
      parts.push(text('24', x + 94, smallY + 17, `font-size="10" fill="${muted}"`));
      parts.push(draw(16, x + 132, smallY + 4, 'outline'));
      parts.push(draw(16, x + 158, smallY + 4, 'filled'));
      parts.push(text('16', x + 186, smallY + 17, `font-size="10" fill="${muted}"`));
    });
  });

  render('glyphs', width, height, parts.join('\n'), schemes.brand.dark.surface);
}

renderGlyphsSheet();
