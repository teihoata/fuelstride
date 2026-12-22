/**
 * The page around a legal document: one inline style built from the design tokens, no script, no
 * cookies and nothing loaded from anywhere else.
 */
import { createHash } from 'node:crypto';

import { buildScheme, FIELDS, SEED_COLOURS, type ColorSchemeHex } from '@fuelstride/design';

import { escapeHtml, LEGAL_PAGES, type LegalDocument, type LegalPageId } from './render.js';

function themeVariables(dark: boolean): string {
  const scheme: ColorSchemeHex = buildScheme(SEED_COLOURS.brand, dark);
  const [deep, mid, vivid, highlight] = FIELDS.stride[dark ? 'dark' : 'light'];
  return [
    `--surface:${scheme.surface}`,
    `--card:${scheme.surfaceContainerLow}`,
    `--raised:${scheme.surfaceContainerHighest}`,
    `--text:${scheme.onSurface}`,
    `--quiet:${scheme.onSurfaceVariant}`,
    `--line:${scheme.outlineVariant}`,
    `--link:${scheme.primary}`,
    `--fill:${scheme.primaryContainer}`,
    `--on-fill:${scheme.onPrimaryContainer}`,
    `--deep:${deep}`,
    `--mid:${mid}`,
    `--vivid:${vivid}`,
    `--highlight:${highlight}`,
    `--on-field:${FIELDS.stride.onField}`,
  ].join(';');
}

const STYLE = `
:root{color-scheme:light dark;${themeVariables(false)}}
@media (prefers-color-scheme:dark){:root{${themeVariables(true)}}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:var(--surface);color:var(--text);font:1.0625rem/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow-wrap:break-word}
.column{max-width:64rem;margin:0 auto;padding:0 1.25rem}
a{color:var(--link);text-underline-offset:.18em}
a:focus-visible{outline:3px solid var(--link);outline-offset:3px}
header{color:var(--on-field);padding:6rem 0 2rem;border-radius:0 0 2.5rem 1.75rem;background:radial-gradient(circle at 100% 0,var(--highlight) 0,var(--vivid) 2.5rem,transparent 9rem),linear-gradient(to top right,var(--deep) 35%,var(--mid))}
.eyebrow{margin:0;font-size:.8125rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
h1{margin:.25rem 0 .75rem;font-size:clamp(2rem,8vw,3.5rem);line-height:1.05;font-weight:800;font-stretch:expanded;text-wrap:balance}
.date{margin:0;font-variant-numeric:tabular-nums}
nav.column{display:flex;flex-wrap:wrap;gap:.5rem;padding-top:1rem}
nav a{display:inline-flex;align-items:center;min-height:3rem;padding:0 1.5rem;border-radius:999px;background:var(--raised);color:var(--text);font-weight:600;text-decoration:none}
nav a[aria-current]{background:var(--fill);color:var(--on-fill)}
main.column{padding-top:.5rem;padding-bottom:3rem}
h2{margin:2.5rem 0 .75rem;font-size:1.5rem;line-height:1.2;font-weight:700;text-wrap:balance}
h3{margin:1.75rem 0 .5rem;font-size:1.1875rem;line-height:1.3;font-weight:700}
p,ul,ol{max-width:70ch;margin:.75rem 0}
ul,ol{padding-left:1.25rem}
li{margin:.4rem 0}
code{font-size:.9em;background:var(--raised);border-radius:.5rem;padding:.05em .3em;overflow-wrap:anywhere}
table{width:100%;border-collapse:separate;border-spacing:0;margin:1.25rem 0;background:var(--card);border-radius:1.75rem;padding:.5rem 1rem;font-size:.9375rem;line-height:1.5}
th,td{text-align:left;vertical-align:top;padding:.75rem .5rem;border-bottom:1px solid var(--line)}
tbody tr:last-child td{border-bottom:0}
footer.column{border-top:1px solid var(--line);padding-top:1.5rem;padding-bottom:3rem;color:var(--quiet)}
@media (max-width:47.99rem){
table,tbody,tr,td{display:block}
table{background:none;padding:0}
thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
tr{background:var(--card);border-radius:1.75rem;padding:.75rem 1.25rem;margin:.75rem 0}
td{border:0;padding:.4rem 0}
td::before{content:attr(data-label);display:block;color:var(--quiet);font-size:.75rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
td:first-child{font-weight:700;font-size:1.0625rem}
td:first-child::before{content:none}
}
`;

/** The smallest policy these pages work under: nothing but their own one style. */
export const LEGAL_CONTENT_SECURITY_POLICY = `default-src 'none'; style-src 'sha256-${createHash(
  'sha256',
)
  .update(STYLE)
  .digest('base64')}'; frame-ancestors 'none'`;

export function legalPageHtml(page: LegalPageId, document: LegalDocument): string {
  const links = Object.entries(LEGAL_PAGES)
    .map(([id, { path, label }]) => {
      const current = id === page ? ' aria-current="page"' : '';
      return `<a href="${path}"${current}>${label}</a>`;
    })
    .join('');
  const title = escapeHtml(document.title);
  return `<!doctype html>
<html lang="en-NZ">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${STYLE}</style>
</head>
<body>
<header><div class="column">
<p class="eyebrow">Fuelstride</p>
<h1>${escapeHtml(document.title.replace(/^Fuelstride /, '').replace(/^./, (first) => first.toUpperCase()))}</h1>
<p class="date">Effective date: ${document.effectiveDate}</p>
</div></header>
<nav class="column" aria-label="Privacy and terms">${links}</nav>
<main class="column">
${document.bodyHtml}</main>
<footer class="column">${links.replaceAll(/ aria-current="page"/g, '').replaceAll('</a><a', '</a> · <a')}</footer>
</body>
</html>
`;
}
