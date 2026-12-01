/**
 * delete_definition tool
 *
 * Delete a definition version. Blocked only if other definitions fork from or depend on it.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { NAME, VERSION_REQUIRED, ORG_NOTE } from './field-descriptions.js';

export const DeleteDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).describe(VERSION_REQUIRED),
});

export function registerDeleteDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'delete_definition',
    'Delete a definition version. A published, deprecated or archived version with dependents or forks returns DELETE_BLOCKED and a recovery action. The response discloses blocker presence only, never hidden identities or counts. ' + ORG_NOTE,
    DeleteDefinitionInputSchema.shape,
    createToolHandler(DeleteDefinitionInputSchema, (n) =>
      registryClient.definitions.delete(n.type, n.name, n.version)
    , { toolName: 'delete_definition', requiresType: true })
  );
}
