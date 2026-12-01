/**
 * is_forkable tool
 *
 * Check if a definition can be forked.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { NAME, VERSION_OPTIONAL, HEAD_VERSION_NOTE } from './field-descriptions.js';

export const IsForkableInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).optional().describe(VERSION_OPTIONAL),
});

export function registerIsForkableTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'is_forkable',
    'Check if a definition version can be forked. ' + HEAD_VERSION_NOTE,
    IsForkableInputSchema.shape,
    createToolHandler(IsForkableInputSchema, (n) =>
      registryClient.forks.isForkable(n.type, n.name, n.version)
    , { toolName: 'is_forkable', requiresType: true })
  );
}
