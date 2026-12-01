/**
 * get_execution_stats tool
 *
 * Get execution statistics for a definition.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { UNVERSIONED_FIGURES_CAVEAT } from './cross-version-caveat.js';
import { NAME } from './field-descriptions.js';

export const GetExecutionStatsInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).optional().describe('Semantic version, e.g. "1.1.0". Selects the route only; the counts are not limited to it. Omit to select the published head.'),
  // RG3: documented in DAYS, but the API parameter is MINUTES — window:7 used
  // to silently mean seven minutes, reported as a weekly figure. The tool
  // keeps the day-denominated contract and converts at this boundary.
  window: z.number().int().positive().max(365).optional().describe('Look-back window in days, 1-365. Converted to minutes for the API; the response echoes windowMinutes.'),
});

export function registerGetExecutionStatsTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'get_execution_stats',
    "Get execution statistics for a definition. The version argument (default: the published head, i.e. the published version, else the newest deprecated or archived one; the literal 'latest' is not accepted) selects the route; the counts are not limited to it. Optional window parameter in DAYS (converted to the API's minute-denominated window; the response echoes windowMinutes)." + ' ' + UNVERSIONED_FIGURES_CAVEAT,
    GetExecutionStatsInputSchema.shape,
    createToolHandler(GetExecutionStatsInputSchema, (n) =>
      registryClient.executions.getStats(n.type, n.name, n.version, n.window === undefined ? undefined : n.window * 24 * 60)
    , { toolName: 'get_execution_stats', requiresType: true, responseNote: UNVERSIONED_FIGURES_CAVEAT })
  );
}
