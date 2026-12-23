import { onlyNormalCase } from '../../coach/checkCriteria';

const WHAT_IF =
  'What should happen if something goes wrong, such as an expired link or a declined card? Add a second criterion for it.';

/** The coach's next step for these criteria once they pass, if there is one. */
export function nextStep(criteria: string): string | undefined {
  return onlyNormalCase(criteria) ? WHAT_IF : undefined;
}
