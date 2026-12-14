/**
 * search_definitions tool
 *
 * Convenience alias — search definitions by keyword. Returns the same compact per-item
 * projection as list_definitions by default (mcp-distribution spec §8.3): until 0.21.0 it
 * returned the full catalog record, about thirty fields including internal ids (`id`,
 * `authorId`, `orgId`), on every search.
 */

import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import {
  DefinitionTypeSchema,
  DefinitionStatusSchema,
  DomainSchema,
  AgentTypeSchema,
  VisibilitySchema,
  AuthorshipTypeSchema,
  SortFieldSchema,
  SortOrderSchema,
  type McpServerToolRegistration,
} from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { toolInteger } from '../utils/tool-integer.js';
import { COMPACT_LIST_FIELDS, toCompactItem } from './list-definitions.js';
import { ORG_NOTE, VISIBILITY_NOTE } from './field-descriptions.js';

export const SearchDefinitionsInputSchema = z.object({
  query: z.string().min(1).describe('Search text. With match "exact" or "prefix" it is the definition name to match; otherwise a keyword query.'),
  match: z.enum(['exact', 'prefix', 'text']).optional()
    .describe('Omit for legacy keyword search. exact/prefix match a literal identifier, trimmed and lowercased.'),
  page: toolInteger().positive().optional().describe('Page number, starting at 1.'),
  sort: SortFieldSchema.optional().describe('Sort field (name, createdAt, updatedAt, executionCount, uniqueExecutionCount).'),
  order: SortOrderSchema.optional().describe('Sort direction (asc, desc).'),
  type: DefinitionTypeSchema.optional().describe('Filter by definition type (agent, command, workflow, pipeline). When a session default is set with set_default_type and you omit this, the default is applied as the filter; there is then no way to search all types until it is cleared.'),
  status: DefinitionStatusSchema.optional().describe('Filter by lifecycle status (draft, published, deprecated, archived).'),
  domain: DomainSchema.optional().describe('Filter by domain (software, security, compliance, legal, medical, financial, scientific, content, general, cognitive-lens).'),
  agent_type: AgentTypeSchema.optional().describe('Filter by agent type (validator, executor, analyst, generator, explorer, forecaster).'),
  visibility: VisibilitySchema.optional().describe('Filter by visibility (private, unlisted, public).'),
  tags: z.array(z.string()).optional().describe('Filter to definitions carrying any of these tags (OR). Tags are not keyword searched.'),
  is_fork: z.boolean().optional().describe('Filter by fork status: true = only forks, false = only originals'),
  authorship_type: AuthorshipTypeSchema.optional().describe('Filter by authorship type: human, agent, collaborative, or automated'),
  limit: z.number().int().positive().max(100).default(20).describe('Page size, 1-100 (default 20).'),
  format: z
    .enum(['compact', 'full'])
    .optional()
    .default('compact')
    .describe(
      "Response verbosity. 'compact' (default) projects each item to " +
        `${COMPACT_LIST_FIELDS.join(', ')} — enough to browse and address a definition. 'full' returns all catalog fields per item ` +
        "(counts, risk, timestamps, authorship). To select other specific fields, combine format:'full' with the fields parameter.",
    ),
});

export function registerSearchDefinitionsTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  server.tool(
    'search_definitions',
    'Search definitions by keyword (default), exact identifier, or literal identifier prefix. Keyword searches sanitized terms of at least 3 characters across name, display_name, description using FULLTEXT; short original searches use name/display_name, and longer searches sanitized below 3 characters also use description. Tags filter independently by OR-any and are not keyword searched. Supports page, limit, sort and order. Returns a compact projection per item by default; pass format: "full" for all catalog fields. ' + ORG_NOTE + ' ' + VISIBILITY_NOTE + ' A session default set with set_default_type is applied as the type filter when type is omitted, and there is then no way to search all types until it is cleared.',
    SearchDefinitionsInputSchema.shape,
    createToolHandler(SearchDefinitionsInputSchema.superRefine((value, ctx) => {
      if ((value.match === 'exact' || value.match === 'prefix') && (!/^[\x20-\x7e]+$/.test(value.query) || value.query.length > 100 || value.query.trim().length === 0)) {
        ctx.addIssue({ code: 'custom', message: 'Identifier must contain 1-100 printable ASCII characters before trimming and be nonblank', path: ['query'] });
      }
      if (value.match === 'text' && (!/^[\x20-\x7e]+$/.test(value.query) || value.query.length > 100 || value.query.trim().length === 0)) {
        ctx.addIssue({ code: 'custom', message: 'Text search requires a nonblank query of 1-100 printable ASCII characters before trimming', path: ['query'] });
      }
    }), async (n) => {
      const result = await registryClient.definitions.list({
        ...(n.match === 'exact' || n.match === 'prefix' ? { name: (n.query as string).trim().toLowerCase() } : { search: n.query }),
        ...(n.match !== undefined ? { match: n.match } : {}),
        ...(n.page !== undefined ? { offset: (n.page - 1) * n.limit } : {}),
        ...(n.sort !== undefined ? { sortBy: n.sort } : {}),
        ...(n.order !== undefined ? { sortOrder: n.order } : {}),
        type: n.type,
        status: n.status,
        domain: n.domain,
        agentType: n.agentType,
        visibility: n.visibility,
        tag: n.tags,
        isFork: n.isFork,
        authorshipType: n.authorshipType,
        limit: n.limit,
      });
      if (n.format === 'full') return result;
      return { ...result, format: 'compact', definitions: result.definitions.map(toCompactItem) };
    }, { toolName: 'search_definitions' })
  );
}
