/**
 * retranslate_definition tool
 *
 * Retranslate a definition with the latest translator version.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { NAME, VERSION_REQUIRED } from './field-descriptions.js';

export const RetranslateDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).describe(VERSION_REQUIRED),
});

export function registerRetranslateDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'retranslate_definition',
    'Retranslate a definition version using the latest translator. The response carries changed:boolean — false means the work ran and produced identical artifacts (a correct no-op), distinguishing it from work that silently did not happen.',
    RetranslateDefinitionInputSchema.shape,
    createToolHandler(RetranslateDefinitionInputSchema, (n) =>
      // The registry retranslates in place and takes no options; send the empty body it has
      // always received for a call without `force`.
      registryClient.translation.retranslate(n.type, n.name, n.version, {})
    , { toolName: 'retranslate_definition', requiresType: true })
  );
}
