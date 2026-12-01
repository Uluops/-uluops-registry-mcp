/**
 * deprecate_definition tool
 *
 * Deprecate a definition with reason and optional successor.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { trimDefinitionResponse } from '../utils/trim-definition.js';
import { API_DEPRECATION_REASON_MAX_CHARS, API_SUCCESSOR_PATTERN } from '../config/api-limits.js';
import { NAME, VERSION_REQUIRED, TRIM_NOTE } from './field-descriptions.js';

export const DeprecateDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).describe(VERSION_REQUIRED),
  reason: z.string().min(1).max(API_DEPRECATION_REASON_MAX_CHARS).describe('Why this version is deprecated, at most 500 characters.'),
  successor: z.string().regex(API_SUCCESSOR_PATTERN, 'Successor must be name or name@version format').optional().describe('Replacement definition as "name" or "name@x.y.z".'),
});

export function registerDeprecateDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'deprecate_definition',
    'Deprecate a definition version with a reason and optional successor. ' + TRIM_NOTE,
    DeprecateDefinitionInputSchema.shape,
    createToolHandler(DeprecateDefinitionInputSchema, (n) =>
      registryClient.definitions.deprecate(n.type, n.name, n.version, {
        reason: n.reason,
        ...(n.successor !== undefined && { successor: n.successor }),
      }),
      { toolName: 'deprecate_definition', requiresType: true, postProcess: trimDefinitionResponse }
    )
  );
}
