import { defineEventHandler } from 'h3';
import { sendEmptyNoContent } from '../../../utils/api-response';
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
    await editorialService.deleteContentItem(id);
    sendEmptyNoContent(event);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
