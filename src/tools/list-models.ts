/**
 * list_models tool
 *
 * List AI models with optional filters.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import {
  ModelTierSchema,
  ModelStatusSchema,
  type McpServerToolRegistration,
} from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';

export const ListModelsInputSchema = z.object({
  provider: z.string().optional().describe('Filter by provider id (see list_providers).'),
  tier: ModelTierSchema.optional().describe('Filter by model tier (budget, standard, premium, reasoning).'),
  status: ModelStatusSchema.optional().describe('Filter by model availability (available, preview, deprecated).'),
});

export function registerListModelsTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'list_models',
    'List available AI models with optional provider, tier, and status filters.',
    ListModelsInputSchema.shape,
    createToolHandler(ListModelsInputSchema, (n) => registryClient.models.list(n), { toolName: 'list_models' })
  );
}
