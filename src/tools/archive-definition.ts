/**
 * archive_definition tool
 *
 * Archive a deprecated definition — terminal lifecycle state.
 * Removes from discovery but keeps the record resolvable by ID.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { trimDefinitionResponse } from '../utils/trim-definition.js';
import { NAME, VERSION_REQUIRED, TRIM_NOTE } from './field-descriptions.js';

export const ArchiveDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).describe(VERSION_REQUIRED),
});

export function registerArchiveDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'archive_definition',
    'Archive a deprecated definition. Published definitions must be deprecated first; an invalid transition returns allowedTransitions. Archived has no further lifecycle transition: the version is removed from discovery, is still resolvable by type, name and version, and can still be deleted. ' + TRIM_NOTE,
    ArchiveDefinitionInputSchema.shape,
    createToolHandler(ArchiveDefinitionInputSchema, (n) =>
      registryClient.definitions.archive(n.type, n.name, n.version),
      { toolName: 'archive_definition', requiresType: true, postProcess: trimDefinitionResponse }
    )
  );
}
