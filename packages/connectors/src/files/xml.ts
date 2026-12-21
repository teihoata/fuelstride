import { XMLParser } from 'fast-xml-parser';
import { SyntaxValidator } from 'fast-xml-validator';

import { FileImportError } from './errors.js';

export type XmlRecord = Record<string, unknown>;

export function isXmlRecord(value: unknown): value is XmlRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function xmlChild(node: unknown, key: string): unknown {
  if (!isXmlRecord(node)) {
    return undefined;
  }
  return node[key];
}

export function xmlChildren(node: unknown, key: string): unknown[] {
  const value = xmlChild(node, key);
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

export function xmlText(node: unknown): string | undefined {
  if (typeof node === 'string') {
    const trimmed = node.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (isXmlRecord(node)) {
    return xmlText(node['#text']);
  }
  return undefined;
}

export function xmlAttr(node: unknown, name: string): string | undefined {
  if (!isXmlRecord(node)) {
    return undefined;
  }
  return xmlText(node[`@_${name}`]);
}

function normaliseKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * Depth-first search for the first element whose local name (ignoring namespace prefixes and
 * punctuation) is one of `names`, returning its node. Used for vendor extension elements.
 */
export function xmlFind(node: unknown, names: readonly string[]): unknown {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = xmlFind(item, names);
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }
  if (!isXmlRecord(node)) {
    return undefined;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith('@_') || key === '#text') {
      continue;
    }
    if (names.includes(normaliseKey(key))) {
      return value;
    }
  }
  for (const value of Object.values(node)) {
    if (typeof value === 'object' && value !== null) {
      const found = xmlFind(value, names);
      if (found !== undefined) {
        return found;
      }
    }
  }
  return undefined;
}

export function decodeXmlText(content: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(content);
  } catch (error) {
    throw new FileImportError('unsupported_file_type', 'The file is not a FIT, GPX or TCX file.', {
      cause: error,
    });
  }
  return text.trimStart();
}

export interface ParsedXml {
  readonly rootName: string;
  readonly root: unknown;
}

export function parseXmlDocument(content: Uint8Array): ParsedXml {
  const text = decodeXmlText(content);
  if (!text.startsWith('<')) {
    throw new FileImportError('unsupported_file_type', 'The file is not a FIT, GPX or TCX file.');
  }
  try {
    SyntaxValidator.validate(text, {
      allowBooleanAttributes: false,
      docType: { maxEntityCount: 32, maxEntitySize: 1024 },
    });
  } catch (error) {
    throw new FileImportError('malformed_file', 'The XML file is malformed.', { cause: error });
  }
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    textNodeName: '#text',
    removeNSPrefix: true,
    parseTagValue: false,
    parseAttributeValue: false,
    trimValues: true,
    ignoreDeclaration: true,
    ignorePiTags: true,
    processEntities: {
      enabled: true,
      maxEntitySize: 1024,
      maxExpansionDepth: 5,
      maxTotalExpansions: 64,
    },
  });
  let parsed: unknown;
  try {
    parsed = parser.parse(text);
  } catch (error) {
    throw new FileImportError('malformed_file', 'The XML file is malformed.', { cause: error });
  }
  if (!isXmlRecord(parsed)) {
    throw new FileImportError('malformed_file', 'The XML file has no root element.');
  }
  const rootName = Object.keys(parsed).find((key) => key !== '#text');
  if (rootName === undefined) {
    throw new FileImportError('malformed_file', 'The XML file has no root element.');
  }
  return { rootName, root: parsed[rootName] };
}
