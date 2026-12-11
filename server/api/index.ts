import { defineEventHandler } from 'h3';
import { throwApiNotFound } from '../utils/validation';

export default defineEventHandler(() => {
  throwApiNotFound();
});
