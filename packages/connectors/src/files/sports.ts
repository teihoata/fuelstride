import type { Sport } from '@fuelstride/core';

function normaliseToken(token: string | undefined): string {
  return token === undefined ? '' : token.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

const SPORT_TOKENS = new Map<string, Sport>([
  ['run', 'run'],
  ['running', 'run'],
  ['jog', 'run'],
  ['jogging', 'run'],
  ['roadrun', 'run'],
  ['roadrunning', 'run'],
  ['treadmill', 'run'],
  ['treadmillrun', 'run'],
  ['indoorrun', 'run'],
  ['indoorrunning', 'run'],
  ['trail', 'trail_run'],
  ['ultra', 'trail_run'],
  ['trailrun', 'trail_run'],
  ['trailrunning', 'trail_run'],
  ['ride', 'ride'],
  ['bike', 'ride'],
  ['biking', 'ride'],
  ['cycling', 'ride'],
  ['roadcycling', 'ride'],
  ['mountainbike', 'ride'],
  ['mountainbiking', 'ride'],
  ['gravelcycling', 'ride'],
  ['ebike', 'ride'],
  ['ebiking', 'ride'],
  ['virtualride', 'virtual_ride'],
  ['virtualcycling', 'virtual_ride'],
  ['indoorcycling', 'virtual_ride'],
  ['spin', 'virtual_ride'],
  ['spinning', 'virtual_ride'],
  ['swim', 'swim'],
  ['swimming', 'swim'],
  ['lapswimming', 'swim'],
  ['poolswim', 'swim'],
  ['openwater', 'open_water_swim'],
  ['openwaterswim', 'open_water_swim'],
  ['openwaterswimming', 'open_water_swim'],
  ['walk', 'walk'],
  ['walking', 'walk'],
  ['hike', 'hike'],
  ['hiking', 'hike'],
  ['mountaineering', 'hike'],
  ['rucking', 'hike'],
  ['row', 'row'],
  ['rowing', 'row'],
  ['indoorrowing', 'row'],
  ['erg', 'row'],
  ['strength', 'strength'],
  ['strengthtraining', 'strength'],
  ['weights', 'strength'],
  ['weighttraining', 'strength'],
  ['lifting', 'strength'],
  ['yoga', 'yoga'],
  ['pilates', 'pilates'],
  ['hiit', 'hiit'],
  ['interval', 'hiit'],
  ['intervals', 'hiit'],
  ['tabata', 'hiit'],
  ['amrap', 'hiit'],
  ['emom', 'hiit'],
  ['circuit', 'hiit'],
  ['ski', 'ski'],
  ['skiing', 'ski'],
  ['crosscountryskiing', 'ski'],
  ['alpineskiing', 'ski'],
  ['snowboard', 'ski'],
  ['snowboarding', 'ski'],
  ['snowshoeing', 'ski'],
  ['paddle', 'paddle'],
  ['paddling', 'paddle'],
  ['kayak', 'paddle'],
  ['kayaking', 'paddle'],
  ['canoe', 'paddle'],
  ['canoeing', 'paddle'],
  ['sup', 'paddle'],
  ['standuppaddle', 'paddle'],
  ['standuppaddleboarding', 'paddle'],
  ['teamsport', 'team_sport'],
  ['football', 'team_sport'],
  ['soccer', 'team_sport'],
  ['rugby', 'team_sport'],
  ['basketball', 'team_sport'],
  ['cricket', 'team_sport'],
  ['hockey', 'team_sport'],
  ['lacrosse', 'team_sport'],
  ['volleyball', 'team_sport'],
  ['baseball', 'team_sport'],
  ['softball', 'team_sport'],
  ['netball', 'team_sport'],
]);

/** Maps a free-text sport label from GPX or TCX to the core `Sport` enum. */
export function mapSportToken(token: string | undefined): Sport {
  return SPORT_TOKENS.get(normaliseToken(token)) ?? 'other';
}

/**
 * Maps the FIT `sport` and `subSport` enum names to the core `Sport` enum. Sub-sports refine the
 * sport where the core model distinguishes it (trail running, virtual rides, open-water swims).
 */
export function mapFitSport(sport: string | undefined, subSport: string | undefined): Sport {
  const sportKey = normaliseToken(sport);
  const subKey = normaliseToken(subSport);

  if (sportKey === 'running') {
    return subKey === 'trail' || subKey === 'ultra' ? 'trail_run' : 'run';
  }
  if (sportKey === 'cycling' || sportKey === 'ebiking') {
    return subKey === 'indoorcycling' || subKey === 'spin' || subKey === 'virtualactivity'
      ? 'virtual_ride'
      : 'ride';
  }
  if (sportKey === 'swimming') {
    return subKey === 'openwater' ? 'open_water_swim' : 'swim';
  }
  if (sportKey === 'walking') {
    return 'walk';
  }
  if (sportKey === 'hiking' || sportKey === 'mountaineering') {
    return 'hike';
  }
  if (sportKey === 'rowing') {
    return 'row';
  }

  return SPORT_TOKENS.get(sportKey) ?? SPORT_TOKENS.get(subKey) ?? 'other';
}
