/**
 * Garmin Connect Developer Program endpoints.
 *
 * The OAuth endpoints and `/user/id` and `/user/registration` paths are from
 * Garmin's published OAuth 2.0 PKCE specification. The Health API and Activity
 * API pull paths and their query parameter names sit behind the Garmin
 * Developer Portal login: the operator must confirm every path below against
 * the approved app's portal documentation before enabling Garmin in
 * production. Everything outside this file is tested against invented
 * payloads.
 */
export const GARMIN_AUTHORIZE_ENDPOINT = 'https://connect.garmin.com/oauth2Confirm';
export const GARMIN_TOKEN_ENDPOINT = 'https://diauth.garmin.com/di-oauth2-service/oauth/token';
export const GARMIN_API_BASE = 'https://apis.garmin.com/wellness-api/rest';

export const GARMIN_USER_ID_ENDPOINT = `${GARMIN_API_BASE}/user/id`;
/** Deletes this app's registration for the user (disconnect/revoke). */
export const GARMIN_USER_REGISTRATION_ENDPOINT = `${GARMIN_API_BASE}/user/registration`;

/**
 * Ping/pull endpoints used by `fetchSince` for Enterprise access (Starter is
 * push-only). The operator confirms these paths in the developer portal.
 */
export const GARMIN_PULL_ENDPOINTS = {
  activities: `${GARMIN_API_BASE}/activities`,
  dailies: `${GARMIN_API_BASE}/dailies`,
  sleeps: `${GARMIN_API_BASE}/sleeps`,
  hrv: `${GARMIN_API_BASE}/hrv`,
  stressDetails: `${GARMIN_API_BASE}/stressDetails`,
  bodyComps: `${GARMIN_API_BASE}/bodyComps`,
  userMetrics: `${GARMIN_API_BASE}/userMetrics`,
} as const;

/**
 * Query parameter names used by Garmin's ping/pull endpoints to select the
 * delivery window in epoch seconds. The operator confirms them in the portal.
 */
export const GARMIN_PULL_WINDOW_PARAMS = {
  start: 'uploadStartTimeInSeconds',
  end: 'uploadEndTimeInSeconds',
} as const;

export const GARMIN_ENV_KEYS = ['GARMIN_CLIENT_ID', 'GARMIN_CLIENT_SECRET'] as const;

/**
 * Garmin's OAuth scope is fixed by the app configuration in the developer
 * portal, so the authorization request does not send a `scope` parameter.
 */
export const GARMIN_SCOPES: readonly string[] = [];
