/**
 * update_definition tool
 *
 * Update a draft definition version with new YAML, visibility, description, or tags.
 * Accepts either inline `yaml` or a `file_path` to read from disk.
 *
 * Smart version-up: If the target version is published or doesn't exist and YAML is
 * provided, automatically creates a new draft at the REQUESTED `version` via the create
 * endpoint instead of failing. The API server takes the version from the YAML content, so the
 * YAML is patched to the requested version first, exactly as update_and_publish does.
 */

import { z } from 'zod';
import type { RegistryClient, UpdateDefinitionBody } from '@uluops/registry-sdk';
import { isNotFoundError } from '@uluops/registry-sdk/errors';
import { isPublishedStatusError } from '../utils/error-guards.js';
import {
  DefinitionTypeWithDefaultSchema,
  VisibilitySchema,
  TierSchema,
  ChangeTypeSchema,
  ProvenanceInputSchema,
  type McpServerToolRegistration,
} from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { resolveYamlInput } from '../utils/read-yaml-file.js';
import { patchYamlVersion } from '../utils/patch-yaml-version.js';
import { trimDefinitionResponse } from '../utils/trim-definition.js';
import { API_YAML_MAX_CHARS, YAML_TOO_LONG_MESSAGE, API_DESCRIPTION_MAX_CHARS, API_TAGS_MAX_ITEMS, API_TAG_MAX_CHARS } from '../config/api-limits.js';

export const UpdateDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1),
  version: z.string().min(1),
  yaml: z.string().max(API_YAML_MAX_CHARS, YAML_TOO_LONG_MESSAGE).optional(),
  file_path: z
    .string()
    .min(1)
    .max(1000)
    .describe('Path to a .yaml/.yml file on the MCP server host (read from the server\'s filesystem, not the caller\'s). Remote callers should pass yaml inline instead.')
    .optional(),
  visibility: VisibilitySchema.optional(),
  tier: TierSchema.optional(),
  description: z.string().max(API_DESCRIPTION_MAX_CHARS).optional(),
  tags: z.array(z.string().max(API_TAG_MAX_CHARS)).max(API_TAGS_MAX_ITEMS).optional(),
  change_type: ChangeTypeSchema.optional(),
  provenance: ProvenanceInputSchema.optional().describe('Authorship provenance. Merges with existing provenance if present.'),
});

export function registerUpdateDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'update_definition',
    'Update a draft definition version with new YAML, visibility, description, or tags.',
    UpdateDefinitionInputSchema.shape,
    createToolHandler(UpdateDefinitionInputSchema, async (n) => {
      const body: UpdateDefinitionBody = {};
      if (n.yaml !== undefined) body.yaml = n.yaml;
      if (n.visibility !== undefined) body.visibility = n.visibility;
      if (n.tier !== undefined) body.tier = n.tier;
      if (n.description !== undefined) body.description = n.description;
      if (n.tags !== undefined) body.tags = n.tags;
      if (n.changeType !== undefined) body.changeType = n.changeType;
      if (n.provenance !== undefined) body.provenance = n.provenance;

      try {
        return await registryClient.definitions.update(n.type, n.name, n.version, body);
      } catch (error: unknown) {
        // Smart version-up: if version doesn't exist or is published, and YAML is
        // provided, auto-create a new draft at the requested version instead of failing.
        // SAFETY: n.yaml is guaranteed non-empty by the guard below. The Zod schema
        // validates yaml as optional string, so it's safe to pass to create().
        // This nested try/catch is intentional — the fallback path (create) can also
        // throw, and we want those errors to propagate to the outer handler.
        if (n.yaml !== undefined && n.yaml !== '' && (isNotFoundError(error) || isPublishedStatusError(error))) {
          // The API reads the version from the YAML, so the requested version has to be
          // written into it; otherwise the draft lands at whatever version the file carried.
          const created = await registryClient.definitions.create(n.type, n.name, {
            yaml: patchYamlVersion(n.yaml, n.version),
            ...(n.visibility !== undefined && { visibility: n.visibility }),
            ...(n.provenance !== undefined && { provenance: n.provenance }),
          });
          // create accepts only yaml, visibility and provenance (CreateDefinitionBody). Say so
          // when the caller sent anything it could not carry, rather than dropping it silently.
          const notApplied = (
            [['tier', n.tier], ['description', n.description], ['tags', n.tags], ['change_type', n.changeType]] as const
          ).filter(([, value]) => value !== undefined).map(([key]) => key);
          const droppedNote = notApplied.length > 0
            ? ` ${notApplied.join(', ')} ${notApplied.length === 1 ? 'was' : 'were'} not applied (a new draft is created from the YAML, visibility and provenance only); call update_definition on the new draft to set ${notApplied.length === 1 ? 'it' : 'them'}.`
            : '';
          return {
            ...created,
            _note: (isNotFoundError(error)
              ? `Version '${String(n.version)}' not found. Created new draft version '${created.version}'.`
              : `Version '${String(n.version)}' is published. Created new draft version '${created.version}'.`) + droppedNote,
          };
        }
        throw error;
      }
    },
      {
        toolName: 'update_definition', requiresType: true,
        preProcess: (input) => resolveYamlInput(input, { required: false }),
        postProcess: trimDefinitionResponse,
      }
    )
  );
}
