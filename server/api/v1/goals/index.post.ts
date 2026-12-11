import { defineEventHandler } from 'h3';
import { createGoalSchema } from '#shared/types/goals';
import { sendCreated } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { readValidatedSchemaBody, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const input = await readValidatedSchemaBody(event, createGoalSchema);
  const { goalsService } = useServerServices(event);

  try {
    const goal = await goalsService.createGoal(input);
    return sendCreated(event, goal);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
