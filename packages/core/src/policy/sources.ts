import type { SourceId } from '../schemas/health.js';

export interface SourcePolicy {
  aiUse: 'allowed' | 'consent_required' | 'forbidden';
  externalAgents: boolean; // may be served over /mcp or in exports to third parties
  maxRetentionDays: number | null; // null means keep until the user deletes
  attribution: string | null; // text that must be shown next to the data
  availability: 'on' | 'operator_opt_in';
}

/** The signed-in user's AI consent, as stored on `Consent`. */
export interface AiConsent {
  aiProcessing: boolean;
  aiSources: readonly SourceId[];
}

/**
 * One policy per source, from `docs/ARCHITECTURE.md` §5.
 *
 * Strava API data is display only: never used by AI, never served to external
 * agents, and purged after 7 days. Garmin and Strava ship behind operator
 * opt-in (Garmin needs either programme approval, or the server owner's switch
 * for personal keys, which Garmin allows for personal, non-commercial use only;
 * Strava needs an approved app).
 * Google Health ships behind operator opt-in until restricted-scope review
 * passes.
 */
export const SOURCE_POLICIES: Record<SourceId, SourcePolicy> = {
  apple_health: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'on',
  },
  health_connect: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'on',
  },
  file_import: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'on',
  },
  manual: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'on',
  },
  oura: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'on',
  },
  whoop: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'on',
  },
  polar: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'on',
  },
  withings: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'on',
  },
  google_health: {
    aiUse: 'consent_required',
    externalAgents: true,
    maxRetentionDays: null,
    attribution: null,
    availability: 'operator_opt_in',
  },
  garmin: {
    aiUse: 'consent_required',
    externalAgents: false,
    maxRetentionDays: null,
    attribution: 'Garmin',
    availability: 'operator_opt_in',
  },
  strava: {
    aiUse: 'forbidden',
    externalAgents: false,
    maxRetentionDays: 7,
    attribution: null,
    availability: 'operator_opt_in',
  },
};

export function policyFor(source: SourceId): SourcePolicy {
  return SOURCE_POLICIES[source];
}

/**
 * Whether data from `source` may be sent to an AI model for this user.
 * A policy only allows it when the user turned AI processing on and included
 * the source in their consented sources; a forbidden source never qualifies.
 */
export function canUseForAi(source: SourceId, consent: AiConsent): boolean {
  const policy = policyFor(source);
  if (policy.aiUse === 'forbidden' || !consent.aiProcessing) return false;
  return consent.aiSources.includes(source);
}

/** Whether data from `source` may be served over /mcp or exported to third parties. */
export function canServeExternalAgents(source: SourceId): boolean {
  return policyFor(source).externalAgents;
}
