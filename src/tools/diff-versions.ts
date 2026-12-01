/**
 * diff_versions tool
 *
 * Compare two versions of a definition (YAML diff).
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { DefinitionTypeWithDefaultSchema, type McpServerToolRegistration } from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { NAME } from './field-descriptions.js';

export const DiffVersionsInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  from: z.string().min(1).describe('Version to compare from, e.g. "1.0.0".'),
  to: z.string().min(1).describe('Version to compare to, e.g. "1.1.0".'),
  full: z.boolean().default(false).describe('Also return the full YAML of both versions. With diff_contract "combined-v1" and format "unified" this is sourceYaml/targetYaml; without the contract, full=true returns raw fromYaml/toYaml and overrides format.'),
  format: z.enum(['sections', 'fields', 'unified']).default('sections').describe('Diff shape: \'sections\' (default) section summary, \'fields\' field-level structural diff with classification, \'unified\' git-style line diff.'),
  diff_contract: z.literal('combined-v1').optional().describe('Opt-in applicable unified patch; requires format=unified. With full=true also returns exact sourceYaml/targetYaml.'),
});

export function registerDiffVersionsTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'diff_versions',
    'Compare two versions of a definition. Returns a section-level summary by default — note that for ADL agents everything nests under one "agent" section, so sectionsModified is always ["agent"]; prefer format="fields" for anything ADL. format="fields" gives a field-level structural diff with classification; its valueDiff entries use diff-match-patch opcodes: [0,"…"]=unchanged, [-1,"…"]=removed, [1,"…"]=added. format="unified" gives a git-style line diff. Select diff_contract="combined-v1" with format="unified" for an applicable patch (empty string for no changes); full=true additionally returns exact sourceYaml/targetYaml. Without the selector, full=true returns raw fromYaml/toYaml and overrides format.',
    DiffVersionsInputSchema.shape,
    createToolHandler(DiffVersionsInputSchema, (n) =>
      registryClient.versions.diff(n.type, n.name, n.from, n.to, { full: n.full, format: n.format, ...(n.diffContract !== undefined && { diffContract: n.diffContract }) })
    , { toolName: 'diff_versions', requiresType: true })
  );
}
