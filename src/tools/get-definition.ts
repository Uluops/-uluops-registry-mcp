/**
 * get_definition tool
 *
 * Get a single definition by type+name, optionally with YAML/runtime/refs.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { NAME, VERSION_OPTIONAL, ORG_NOTE, VISIBILITY_NOTE } from './field-descriptions.js';

export const GetDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().optional().describe(VERSION_OPTIONAL),
  include_yaml: z.boolean().optional().describe('Include the definition YAML (the yaml field) in the response.'),
  include_runtime: z.boolean().optional().describe('Include the rendered runtime markdown (the runtimeMd field) in the response.'),
  include_refs: z.boolean().optional().describe('Include the definition\'s cross-references in the response.'),
  normalize: z.boolean().optional().describe('Request server-side normalization (authoring to runtime structural transform); the result is returned as `normalized`, or an error message if normalization failed.'),
});

export function registerGetDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'get_definition',
    'Get a single definition by type and name. Optionally include YAML content, runtime markdown, or cross-references. Omit version to select the published head (the published version, else the newest deprecated or archived one; never a draft). ' + ORG_NOTE + ' ' + VISIBILITY_NOTE,
    GetDefinitionInputSchema.shape,
    createToolHandler(GetDefinitionInputSchema, (n) => {
      const options: Record<string, unknown> = {};
      if (n.includeYaml !== undefined) options.includeYaml = n.includeYaml;
      if (n.includeRuntime !== undefined) options.includeRuntime = n.includeRuntime;
      if (n.includeRefs !== undefined) options.includeRefs = n.includeRefs;
      if (n.normalize !== undefined) options.normalize = n.normalize;
      return registryClient.definitions.get(n.type, n.name, n.version, options);
    }, { toolName: 'get_definition', requiresType: true })
  );
}
