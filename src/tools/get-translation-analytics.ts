/**
 * get_translation_analytics tool
 *
 * Get versions grouped by translator version with aggregate metrics.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { CROSS_VERSION_CAVEAT } from './cross-version-caveat.js';
import { NAME } from './field-descriptions.js';

export const GetTranslationAnalyticsInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
});

export function registerGetTranslationAnalyticsTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'get_translation_analytics',
    'Get definition versions grouped by translator version with aggregate metrics (pass rate, score, run count).' + ' ' + CROSS_VERSION_CAVEAT,
    GetTranslationAnalyticsInputSchema.shape,
    createToolHandler(GetTranslationAnalyticsInputSchema, (n) =>
      registryClient.analytics.getTranslation(n.type, n.name)
    , { toolName: 'get_translation_analytics', requiresType: true, responseNote: CROSS_VERSION_CAVEAT })
  );
}
