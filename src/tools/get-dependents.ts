/**
 * get_dependents tool
 *
 * Get reverse dependency graph for a definition.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { NAME, VERSION_OPTIONAL, HEAD_VERSION_NOTE } from './field-descriptions.js';

export const GetDependentsInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).optional().describe(VERSION_OPTIONAL),
});

export function registerGetDependentsTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'get_dependents',
    'Get the reverse dependency graph — what depends on this definition version. ' + HEAD_VERSION_NOTE,
    GetDependentsInputSchema.shape,
    createToolHandler(GetDependentsInputSchema, (n) =>
      registryClient.dependencies.getDependents(n.type, n.name, n.version)
    , { toolName: 'get_dependents', requiresType: true })
  );
}
