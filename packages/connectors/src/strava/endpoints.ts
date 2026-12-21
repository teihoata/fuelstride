/** Strava OAuth and API v3 endpoints. */
export const STRAVA_AUTHORIZE_ENDPOINT = 'https://www.strava.com/oauth/authorize';
export const STRAVA_TOKEN_ENDPOINT = 'https://www.strava.com/oauth/token';
export const STRAVA_REVOKE_ENDPOINT = 'https://www.strava.com/oauth/revoke';
export const STRAVA_API_BASE = 'https://www.strava.com/api/v3';
export const STRAVA_ACTIVITIES_ENDPOINT = `${STRAVA_API_BASE}/athlete/activities`;
export const STRAVA_PUSH_SUBSCRIPTIONS_ENDPOINT = `${STRAVA_API_BASE}/push_subscriptions`;

export function stravaActivityEndpoint(id: string): string {
  return `${STRAVA_API_BASE}/activities/${encodeURIComponent(id)}`;
}

export const STRAVA_ENV_KEYS = ['STRAVA_CLIENT_ID', 'STRAVA_CLIENT_SECRET'] as const;

/**
 * Read access to the athlete's activities, including Only You activities when
 * granted. Strava does not document PKCE, so the server-side exchange uses the
 * client secret.
 */
export const STRAVA_SCOPES = ['activity:read_all'] as const;

/** Strava allows one push subscription per application. */
export const STRAVA_POLICY_NOTE = 'Shown to you only, never used by AI, kept 7 days.';
