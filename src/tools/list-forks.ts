/**
 * list_forks tool
 *
 * List forks of a definition.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { NAME, VERSION_OPTIONAL, HEAD_VERSION_NOTE } from './field-descriptions.js';

export const ListForksInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).optional().describe(VERSION_OPTIONAL),
});

export function registerListForksTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'list_forks',
    'List all forks of a definition version. ' + HEAD_VERSION_NOTE,
    ListForksInputSchema.shape,
    createToolHandler(ListForksInputSchema, (n) =>
      registryClient.forks.list(n.type, n.name, n.version)
    , { toolName: 'list_forks', requiresType: true })
  );
}
