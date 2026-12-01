/**
 * upgrade_definition tool
 *
 * Upgrade a definition from legacy format.
 * Accepts either inline `yaml` or a `file_path` to read from disk.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { resolveYamlInput } from '../utils/read-yaml-file.js';
import { API_YAML_MAX_CHARS, YAML_TOO_LONG_MESSAGE } from '../config/api-limits.js';
import { NAME, YAML_FIELD } from './field-descriptions.js';

export const UpgradeDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  yaml: z.string().min(1).max(API_YAML_MAX_CHARS, YAML_TOO_LONG_MESSAGE).optional().describe(YAML_FIELD),
  file_path: z
    .string()
    .min(1)
    .max(1000)
    .describe('Path to a .yaml/.yml file on the MCP server host (read from the server\'s filesystem, not the caller\'s). Remote callers should pass yaml inline instead.')
    .optional(),
});

export function registerUpgradeDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'upgrade_definition',
    'Upgrade a legacy definition without storage/translation metadata to a new major version. Current-format or already translated definitions refuse; use publish or retranslate as appropriate. If response validation fails after a write, read the definition and versions before retrying.',
    UpgradeDefinitionInputSchema.shape,
    createToolHandler(UpgradeDefinitionInputSchema, (n) =>
      registryClient.translation.upgradeDefinition(n.type, n.name, { yaml: n.yaml }),
      {
        toolName: 'upgrade_definition', requiresType: true,
        preProcess: (input) => resolveYamlInput(input, { required: true }),
      }
    )
  );
}
