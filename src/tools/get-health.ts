/**
 * get_health tool
 *
 * Get health grade and issue profile for a definition.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { POOLED_VERSIONS_CAVEAT } from './cross-version-caveat.js';
import { NAME } from './field-descriptions.js';

export const GetHealthInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).optional().describe('Semantic version, e.g. "1.1.0". Omit to select the published head. The figures pool every version of the definition whichever you pass.'),
});

export function registerGetHealthTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'get_health',
    'Get health grade (A-F), issue profile, and contributing factors for a definition. Health scores are provisional (weight tables pending calibration). The pass-rate factor only feeds health when 3+ qualifying actors stand behind it (voter-weighted, actor-diversity gated) — thin-actor definitions read as insufficient-data rather than confidently scored. Omitting version selects the published head (the published version, else the newest deprecated or archived one); the figures pool every version either way. The literal "latest" is not accepted.' + ' ' + POOLED_VERSIONS_CAVEAT,
    GetHealthInputSchema.shape,
    createToolHandler(GetHealthInputSchema, (n) =>
      registryClient.analytics.getHealth(n.type, n.name, n.version)
    , { toolName: 'get_health', requiresType: true, responseNote: POOLED_VERSIONS_CAVEAT })
  );
}
