/**
 * Turns `docs/PRIVACY.md` and `docs/TERMS.md` into the HTML of `/privacy` and `/terms`. Those two
 * documents are the only copy of the text: the server reads them when it starts, so the pages and
 * the repository cannot differ. The Markdown is ours and trusted; configured values are escaped.
 */
import { readFileSync } from 'node:fs';

import { Marked, type Tokens } from 'marked';

export interface LegalContact {
  operatorName: string | null;
  contactEmail: string | null;
}

export interface LegalDocument {
  title: string;
  effectiveDate: string;
  /** The text after the title and effective date, as HTML. */
  bodyHtml: string;
}

export const LEGAL_PAGES = {
  privacy: { path: '/privacy', file: 'PRIVACY.md', label: 'Privacy' },
  terms: { path: '/terms', file: 'TERMS.md', label: 'Terms' },
} as const;

export type LegalPageId = keyof typeof LEGAL_PAGES;

/** The same depth from `src/legal` and from the built `dist/legal`. */
export function readLegalSource(page: LegalPageId): string {
  return readFileSync(
    new URL(`../../../../docs/${LEGAL_PAGES[page].file}`, import.meta.url),
    'utf8',
  );
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

/** The anchor GitHub gives a heading, so in-page links work in both places. */
function anchorFor(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replaceAll(' ', '-');
}

function pageHref(href: string): string {
  const [target, anchor] = href.split('#');
  const page = Object.values(LEGAL_PAGES).find((candidate) => candidate.file === target);
  if (page === undefined) return href;
  return anchor === undefined ? page.path : `${page.path}#${anchor}`;
}

const markdown = new Marked({
  renderer: {
    heading({ tokens, depth, text }: Tokens.Heading): string {
      const level = String(depth);
      return `<h${level} id="${anchorFor(text)}">${this.parser.parseInline(tokens)}</h${level}>\n`;
    },
    link({ href, tokens }: Tokens.Link): string {
      return `<a href="${escapeHtml(pageHref(href))}">${this.parser.parseInline(tokens)}</a>`;
    },
    // Each cell names its column, so a narrow screen can stack a row instead of scrolling sideways.
    // The explicit roles keep it a table to a screen reader when CSS does that.
    table({ header, rows }: Tokens.Table): string {
      const labels = header.map((cell) => escapeHtml(cell.text.replaceAll('*', '')));
      const head = header
        .map(
          (cell) =>
            `<th role="columnheader" scope="col">${this.parser.parseInline(cell.tokens)}</th>`,
        )
        .join('');
      const body = rows
        .map((row) => {
          const cells = row
            .map(
              (cell, column) =>
                `<td role="cell" data-label="${labels[column] ?? ''}">${this.parser.parseInline(cell.tokens)}</td>`,
            )
            .join('');
          return `<tr role="row">${cells}</tr>`;
        })
        .join('\n');
      return `<table role="table"><thead role="rowgroup"><tr role="row">${head}</tr></thead>\n<tbody role="rowgroup">${body}</tbody></table>\n`;
    },
  },
});

/** The text between these comments is replaced when the operator has set their name or address. */
const OPERATOR_BLOCK = /<!-- operator -->[\s\S]*?<!-- \/operator -->/g;

function contactHtml({ operatorName, contactEmail }: LegalContact): string {
  const name = operatorName === null ? '' : `This server is run by ${escapeHtml(operatorName)}. `;
  if (contactEmail === null) {
    return `<p>${name}To ask a question, or to see or correct your information, contact the person who runs this server (the person who gave you access).</p>`;
  }
  const email = escapeHtml(contactEmail);
  // Cloudflare's email obfuscation would replace the address with a script this page cannot run.
  return `<p>${name}For questions, or to see or correct your information, email <!--email_off--><a href="mailto:${email}">${email}</a><!--/email_off-->.</p>`;
}

export function renderLegalDocument(source: string, contact: LegalContact): LegalDocument {
  const parts = /^# (.+)\n\s*\*\*Effective date:\*\* (\d{2}\/\d{2}\/\d{4})\n([\s\S]*)$/.exec(
    source,
  );
  const [, title, effectiveDate, body] = parts ?? [];
  if (title === undefined || effectiveDate === undefined || body === undefined) {
    throw new Error('A legal document must start with its title and effective date');
  }
  const configured = contact.operatorName !== null || contact.contactEmail !== null;
  const text = configured ? body.replace(OPERATOR_BLOCK, () => contactHtml(contact)) : body;
  const html = markdown.parse(text.replace(/<!-- \/?operator -->\n?/g, ''), { async: false });
  return { title, effectiveDate, bodyHtml: html };
}
