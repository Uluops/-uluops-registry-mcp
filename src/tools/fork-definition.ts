/**
 * fork_definition tool
 *
 * Fork a definition.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { API_DEFINITION_NAME_MAX_CHARS, API_DEFINITION_NAME_PATTERN } from '../config/api-limits.js';
import { NAME, FORK_ORG_NOTE } from './field-descriptions.js';

export const ForkDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).describe('Version of the source definition to fork, e.g. "1.0.0".'),
  new_name: z.string().min(1).max(API_DEFINITION_NAME_MAX_CHARS).regex(API_DEFINITION_NAME_PATTERN, 'Name must be lowercase letters, numbers, and hyphens').describe('Name of the new fork: lowercase letters, digits and hyphens, starting with a letter, at most 200 characters.'),
  description: z.string().optional().describe('Description for the fork.'),
  display_name: z.string().min(1).optional().describe('Display name for the fork. Defaults to one derived from new_name.'),
});

export function registerForkDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'fork_definition',
    'Fork a definition version under a new name. The fork starts at version 1.0.0 regardless of the source version (it is a new artifact with its own history). Its default display_name derives from the new name — pass display_name to override. ' + FORK_ORG_NOTE,
    ForkDefinitionInputSchema.shape,
    createToolHandler(ForkDefinitionInputSchema, (n) =>
      registryClient.forks.create(n.type, n.name, n.version, {
        name: n.newName,
        ...(n.description !== undefined && { description: n.description }),
        ...(n.displayName !== undefined && { displayName: n.displayName }),
      })
    , { toolName: 'fork_definition', requiresType: true })
  );
}
