import {
  runCoachTurn,
  type CoachAgent,
  type CoachModelClient,
  type CoachTurn,
  type CoachTurnInput,
} from '@fuelstride/ai';

/** Build a `CoachAgent` around any `CoachModelClient` (used by tests with the fake model). */
export function createCoachAgentFromModel(model: CoachModelClient): CoachAgent {
  return {
    model: model.model,
    effort: model.effort,
    stream: (input: CoachTurnInput): CoachTurn => runCoachTurn(model, input),
  };
}
