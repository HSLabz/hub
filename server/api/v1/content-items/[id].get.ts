import { defineEventHandler } from 'h3';
import { sendOk } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import {
  getValidatedSchemaParams,
  idParamSchema,
  rethrowH3Error,
} from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { id } = await getValidatedSchemaParams(event, idParamSchema);
  const { editorialService } = useServerServices(event);

  try {
    const item = await editorialService.getContentItemById(id);
    return sendOk(event, item);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
