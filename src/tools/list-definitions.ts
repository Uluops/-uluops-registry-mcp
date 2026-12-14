/**
 * list_definitions tool
 *
 * List definitions with filters (type, status, domain, visibility, search, tags, pagination).
 * Returns a compact per-item projection by default; pass format:'full' for all
 * catalog fields. The public catalog is large enough (558+ definitions) that an
 * unprojected default page exceeds MCP client response limits (RE-PROBE-02 N4)
 * — the 2-space pretty-printed full shape is ~26 fields/item × 50 items.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import {
  DefinitionTypeSchema,
  DefinitionStatusSchema,
  DomainSchema,
  AgentTypeSchema,
  VisibilitySchema,
  SortFieldSchema,
  SortOrderSchema,
  AuthorshipTypeSchema,
  type McpServerToolRegistration,
} from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { toolInteger } from '../utils/tool-integer.js';
import { ORG_NOTE, VISIBILITY_NOTE } from './field-descriptions.js';

/** Per-item projection served by format:'compact' (the default). */
export const COMPACT_LIST_FIELDS = [
  'type',
  'name',
  // Which org the row belongs to (`@org/name`). Since 0.11.0 lists are not
  // narrowed by ULUOPS_ORG_SLUG, so two orgs' rows of one name can appear
  // together; without this they are indistinguishable (review run #219).
  'namespace',
  'version',
  'status',
  'visibility',
  'description',
  'relevance',
] as const;

export const ListDefinitionsInputSchema = z.object({
  type: DefinitionTypeSchema.optional().describe('Filter by definition type (agent, command, workflow, pipeline). When a session default is set with set_default_type and you omit this, the default is applied as the filter; there is then no way to list all types until it is cleared.'),
  status: DefinitionStatusSchema.optional().describe('Filter by lifecycle status (draft, published, deprecated, archived).'),
  domain: DomainSchema.optional().describe('Filter by domain (software, security, compliance, legal, medical, financial, scientific, content, general, cognitive-lens).'),
  agent_type: AgentTypeSchema.optional().describe('Filter by agent type (validator, executor, analyst, generator, explorer, forecaster).'),
  visibility: VisibilitySchema.optional().describe('Filter by visibility (private, unlisted, public).'),
  search: z.string().optional().describe('Keyword search text. With match "text" it must be nonblank printable ASCII of at most 100 characters. Cannot be combined with name.'),
  name: z.string().min(1).max(100).regex(/^[\x20-\x7e]+$/).transform((value) => value.trim().toLowerCase()).refine((value) => value.length > 0, 'Identifier must be nonblank').optional()
    .describe('Literal identifier, trimmed and lowercased. Defaults to exact matching; punctuation is preserved.'),
  match: z.enum(['exact', 'prefix', 'text']).optional().describe('Matching mode: "exact" (name equals the identifier), "prefix" (name starts with the identifier) or "text" (keyword search over search).'),
  tags: z.array(z.string()).optional().describe('Filter to definitions carrying any of these tags (OR). Tags are not keyword searched.'),
  is_fork: z.boolean().optional().describe('Filter by fork status: true = only forks, false = only originals'),
  authorship_type: AuthorshipTypeSchema.optional().describe('Filter by authorship type: human, agent, collaborative, or automated'),
  sort: SortFieldSchema.optional().describe('Sort field (name, createdAt, updatedAt, executionCount, uniqueExecutionCount).'),
  order: SortOrderSchema.optional().describe('Sort direction (asc, desc).'),
  page: toolInteger().positive().optional().describe('Page number, starting at 1.'),
  limit: z.number().int().positive().max(100).optional().describe('Page size, 1-100. With page and no limit, 50 (the API default) is used.'),
  format: z
    .enum(['compact', 'full'])
    .optional()
    .default('compact')
    .describe(
      "Response verbosity. 'compact' (default) projects each item to " +
        `${COMPACT_LIST_FIELDS.join(', ')} — enough to browse and address a ` +
        "definition. 'full' returns all catalog fields per item (counts, risk, " +
        'timestamps, authorship). To select other specific fields, combine ' +
        "format:'full' with the fields parameter.",
    ),
});

/** Project one catalog item down to the compact field set. Shared with search_definitions. */
export function toCompactItem(item: unknown): unknown {
  if (typeof item !== 'object' || item === null) return item;
  const obj = item as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const field of COMPACT_LIST_FIELDS) {
    if (field in obj) {
      result[field] = obj[field];
    }
  }
  return result;
}

export function registerListDefinitionsTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'list_definitions',
    'List registry definitions with optional filters (type, status, domain, visibility, search, ' +
      'name, match, tags, pagination). name implies exact identifier matching; match=prefix matches a literal prefix. ' +
      'Keyword text uses FULLTEXT over name, display_name, description for sanitized terms of at least 3 characters; ' +
      'short original searches use name/display_name, and longer searches sanitized below 3 characters also use description. ' +
      'Tags filter independently by OR-any and are not keyword searched. ' +
      "Returns a compact projection per item by default; pass format:'full' " +
      'for all catalog fields. ' + ORG_NOTE + ' ' + VISIBILITY_NOTE +
      ' A session default set with set_default_type is applied as the type filter when type is omitted, and there is then no way to list all types until it is cleared.',
    ListDefinitionsInputSchema.shape,
    createToolHandler(ListDefinitionsInputSchema.superRefine((value, ctx) => {
      const error = value.name !== undefined
        ? (value.search !== undefined || value.match === 'text')
        : (value.match === 'exact' || value.match === 'prefix' || (value.match === 'text' && (value.search === undefined || !/^[\x20-\x7e]+$/.test(value.search) || value.search.length > 100 || value.search.trim().length === 0)));
      if (error) ctx.addIssue({ code: 'custom', message: 'exact/prefix require name without search; text requires nonblank printable ASCII search of at most 100 characters without name' });
    }), async (n) => {
      const query: Record<string, unknown> = {};
      if (n.type !== undefined) query.type = n.type;
      if (n.status !== undefined) query.status = n.status;
      if (n.domain !== undefined) query.domain = n.domain;
      if (n.agentType !== undefined) query.agentType = n.agentType;
      if (n.visibility !== undefined) query.visibility = n.visibility;
      if (n.search !== undefined) query.search = n.search;
      if (n.name !== undefined) query.name = n.name;
      if (n.match !== undefined) query.match = n.match;
      if (n.tags !== undefined) query.tag = n.tags;
      if (n.isFork !== undefined) query.isFork = n.isFork;
      if (n.authorshipType !== undefined) query.authorshipType = n.authorshipType;
      if (n.sort !== undefined) query.sortBy = n.sort;
      if (n.order !== undefined) query.sortOrder = n.order;
      // 50 mirrors the API's default page size — offsets must be computed with
      // the same value the server will apply when no limit is sent.
      if (n.page !== undefined) {
        query.offset = (n.page - 1) * (n.limit ?? 50);
        query.limit = n.limit ?? 50;
      }
      if (n.limit !== undefined) query.limit = n.limit;
      const result = await registryClient.definitions.list(query);
      if (n.format === 'full') {
        return result;
      }
      return {
        ...result,
        format: 'compact',
        definitions: result.definitions.map(toCompactItem),
      };
    }, { toolName: 'list_definitions' })
  );
}
