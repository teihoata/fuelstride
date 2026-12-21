import { describe, expect, it } from 'vitest';

import { SOURCE_IDS, type SourceId } from '../src/schemas/health.js';
import {
  SOURCE_POLICIES,
  canServeExternalAgents,
  canUseForAi,
  policyFor,
  type SourcePolicy,
} from '../src/policy/sources.js';

const expectedPolicies: readonly (readonly [SourceId, SourcePolicy])[] = [
  [
    'apple_health',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'on',
    },
  ],
  [
    'health_connect',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'on',
    },
  ],
  [
    'file_import',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'on',
    },
  ],
  [
    'manual',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'on',
    },
  ],
  [
    'oura',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'on',
    },
  ],
  [
    'whoop',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'on',
    },
  ],
  [
    'polar',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'on',
    },
  ],
  [
    'withings',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'on',
    },
  ],
  [
    'google_health',
    {
      aiUse: 'consent_required',
      externalAgents: true,
      maxRetentionDays: null,
      attribution: null,
      availability: 'operator_opt_in',
    },
  ],
  [
    'garmin',
    {
      aiUse: 'consent_required',
      externalAgents: false,
      maxRetentionDays: null,
      attribution: 'Garmin',
      availability: 'operator_opt_in',
    },
  ],
  [
    'strava',
    {
      aiUse: 'forbidden',
      externalAgents: false,
      maxRetentionDays: 7,
      attribution: null,
      availability: 'operator_opt_in',
    },
  ],
];

const allSources = [...SOURCE_IDS];

describe('source policy table', () => {
  it('lists every source once', () => {
    expect(expectedPolicies.map(([source]) => source).sort()).toEqual([...SOURCE_IDS].sort());
    expect(Object.keys(SOURCE_POLICIES).sort()).toEqual([...SOURCE_IDS].sort());
  });

  it.each(expectedPolicies)('%s matches its policy row', (source, policy) => {
    expect(SOURCE_POLICIES[source]).toEqual(policy);
    expect(policyFor(source)).toEqual(policy);
    expect(canServeExternalAgents(source)).toBe(policy.externalAgents);
  });

  it.each(expectedPolicies)(
    '%s is usable for AI only per its row and consent',
    (source, policy) => {
      expect(canUseForAi(source, { aiProcessing: false, aiSources: allSources })).toBe(false);
      expect(canUseForAi(source, { aiProcessing: true, aiSources: [] })).toBe(false);
      expect(
        canUseForAi(source, {
          aiProcessing: true,
          aiSources: allSources.filter((candidate) => candidate !== source),
        }),
      ).toBe(false);
      expect(canUseForAi(source, { aiProcessing: true, aiSources: allSources })).toBe(
        policy.aiUse === 'consent_required',
      );
    },
  );

  it('never allows Strava data for AI or external agents and keeps it 7 days', () => {
    expect(policyFor('strava')).toEqual({
      aiUse: 'forbidden',
      externalAgents: false,
      maxRetentionDays: 7,
      attribution: null,
      availability: 'operator_opt_in',
    });
    expect(
      canUseForAi('strava', { aiProcessing: true, aiSources: ['strava', 'apple_health'] }),
    ).toBe(false);
    expect(canServeExternalAgents('strava')).toBe(false);
  });

  it('requires Garmin to carry its attribution and stay off external agents', () => {
    expect(policyFor('garmin').attribution).toBe('Garmin');
    expect(canServeExternalAgents('garmin')).toBe(false);
    expect(policyFor('google_health').availability).toBe('operator_opt_in');
  });
});
