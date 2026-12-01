/**
 * get_dependencies tool
 *
 * Get forward dependency graph for a definition.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { toolInteger } from '../utils/tool-integer.js';

export const GetDependenciesInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1),
  version: z.string().min(1).optional(),
  depth: toolInteger().positive().optional(),
});

export function registerGetDependenciesTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'get_dependencies',
    'Get the forward dependency graph for a definition version. Omit version to use the latest published version.',
    GetDependenciesInputSchema.shape,
    createToolHandler(GetDependenciesInputSchema, (n) => {
      const options: Record<string, unknown> = {};
      if (n.depth !== undefined) options.maxDepth = n.depth;
      return registryClient.dependencies.get(n.type, n.name, n.version, options);
    }, { toolName: 'get_dependencies', requiresType: true })
  );
}
