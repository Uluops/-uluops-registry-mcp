/**
 * get_fork_lineage tool
 *
 * Get fork ancestry chain.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { NAME, VERSION_OPTIONAL, HEAD_VERSION_NOTE } from './field-descriptions.js';

export const GetForkLineageInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).optional().describe(VERSION_OPTIONAL),
});

export function registerGetForkLineageTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'get_fork_lineage',
    'Get the fork ancestry chain for a definition version. ' + HEAD_VERSION_NOTE,
    GetForkLineageInputSchema.shape,
    createToolHandler(GetForkLineageInputSchema, (n) =>
      registryClient.forks.getAncestry(n.type, n.name, n.version)
    , { toolName: 'get_fork_lineage', requiresType: true })
  );
}
