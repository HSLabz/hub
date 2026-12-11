import { defineEventHandler } from 'h3';
import { updateGoalSchema } from '#shared/types/goals';
import { sendOk } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import {
  getValidatedSchemaParams,
  idParamSchema,
  readValidatedSchemaBody,
  rethrowH3Error,
} from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { id } = await getValidatedSchemaParams(event, idParamSchema);
  const input = await readValidatedSchemaBody(event, updateGoalSchema);
  const { goalsService } = useServerServices(event);

  try {
    const updated = await goalsService.updateGoal(id, input);
    return sendOk(event, updated);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
