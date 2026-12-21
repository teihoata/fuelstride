import { readFileSync } from 'node:fs';

import { Encoder } from '@garmin/fitsdk';

export const USER_ID = '01936c8e-1c2a-7000-8000-000000000001';

export type FixtureName = 'sample.fit' | 'sample.gpx' | 'sample.tcx';

export function readFixture(name: FixtureName): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
}

export function encodeFit(messages: readonly Record<string, unknown>[]): Uint8Array {
  const encoder = new Encoder();
  for (const message of messages) {
    encoder.writeMesg(message as unknown as Parameters<Encoder['writeMesg']>[0]);
  }
  return encoder.close();
}

export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}
