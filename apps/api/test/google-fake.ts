import { exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from 'jose';

import { GOOGLE_JWKS_URL, GOOGLE_TOKEN_URL, type FetchLike } from '../src/auth/google.js';

export const CLIENT_ID = 'fake-client-id.apps.googleusercontent.com';
export const CLIENT_SECRET = 'fake-client-secret';

export interface FakeIdentity {
  sub: string;
  email: string;
  email_verified: boolean | string;
}

/** Stands in for Google's token endpoint and published keys. */
export class FakeGoogle {
  identity: FakeIdentity = {
    sub: 'google-sub-1',
    email: 'Alex.Tane@Example.test',
    email_verified: true,
  };
  /** Claims that replace the honest ones in the next ID tokens. */
  overrides: Record<string, unknown> = {};
  /** The nonce from the authorization URL, as Google would echo it. */
  nonce = '';
  down = false;
  signWithWrongKey = false;
  readonly tokenRequests: URLSearchParams[] = [];

  private constructor(
    private readonly key: CryptoKey,
    private readonly otherKey: CryptoKey,
    private readonly publicJwk: JWK,
    private readonly now: () => Date,
  ) {}

  static async create(now: () => Date): Promise<FakeGoogle> {
    const pair = await generateKeyPair('RS256');
    const other = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'fake-key', alg: 'RS256' };
    return new FakeGoogle(pair.privateKey, other.privateKey, jwk, now);
  }

  fetch: FetchLike = async (url, init) => {
    if (this.down) throw new TypeError('network is down');
    if (url === GOOGLE_JWKS_URL) return Response.json({ keys: [this.publicJwk] });
    if (url !== GOOGLE_TOKEN_URL) throw new Error(`Unexpected request to ${url}`);
    this.tokenRequests.push(new URLSearchParams(init?.body as string));
    return Response.json({ id_token: await this.idToken(), access_token: 'fake-access-token' });
  };

  private async idToken(): Promise<string> {
    const seconds = Math.floor(this.now().getTime() / 1000);
    return new SignJWT({
      iss: 'https://accounts.google.com',
      aud: CLIENT_ID,
      iat: seconds,
      exp: seconds + 3600,
      nonce: this.nonce,
      ...this.identity,
      ...this.overrides,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'fake-key' })
      .sign(this.signWithWrongKey ? this.otherKey : this.key);
  }
}
