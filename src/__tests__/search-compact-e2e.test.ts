/**
 * search_definitions through the registration path an MCP client uses: registerAllTools, so the
 * `fields` meta-parameter wrapper (tools/index.ts withFieldsParam) and createToolHandler's fields
 * filter run on the compact projection (mcp-distribution spec §8.3; review run #7, test-architect).
 */
import { describe, it, expect, vi } from 'vitest';
import type { RegistryClient } from '@uluops/registry-sdk';
import { registerAllTools } from '../tools/index.js';

type Handler = (args: Record<string, unknown>) => Promise<{ isError?: boolean; content: Array<{ text: string }> }>;

const row = {
  id: '00000000-0000-4000-a000-000000000001', authorId: 'u-1', orgId: 'o-1', executionCount: 5,
  type: 'agent', name: 'test', namespace: '@acme/test', version: '1.0.0', status: 'published',
  visibility: 'public', description: 'A test',
};
const page = { definitions: [row], total: 41, limit: 20, offset: 20, hasMore: true };

function search(response: unknown): { handler: Handler; shape: Record<string, unknown> } {
  const tools = new Map<string, { handler: Handler; shape: Record<string, unknown> }>();
  const server = { tool: (name: string, _d: string, shape: Record<string, unknown>, handler: Handler) => { tools.set(name, { handler, shape }); } };
  const client = { definitions: { list: vi.fn().mockResolvedValue(response) } } as unknown as RegistryClient;
  registerAllTools(server as never, client);
  return tools.get('search_definitions') as { handler: Handler; shape: Record<string, unknown> };
}
const body = (r: { content: Array<{ text: string }> }) => JSON.parse(r.content[0].text) as Record<string, unknown>;

describe('search_definitions via registerAllTools', () => {
  it('exposes both format and fields to the client', () => {
    expect(Object.keys(search(page).shape)).toEqual(expect.arrayContaining(['format', 'fields', 'query']));
  });

  it('is compact by default and keeps pagination metadata', async () => {
    const out = body(await search(page).handler({ query: 'test' }));
    expect(out.definitions).toEqual([{ type: 'agent', name: 'test', namespace: '@acme/test', version: '1.0.0', status: 'published', visibility: 'public', description: 'A test' }]);
    expect(out).toMatchObject({ total: 41, limit: 20, offset: 20, hasMore: true, format: 'compact' });
  });

  it('fields selects within the compact projection and keeps pagination', async () => {
    const out = body(await search(page).handler({ query: 'test', fields: ['name'] }));
    expect(out.definitions).toEqual([{ name: 'test' }]);
    expect(out).toMatchObject({ total: 41, hasMore: true });
  });

  it('fields naming a full-only field is refused on compact, and works with format full', async () => {
    const refused = await search(page).handler({ query: 'test', fields: ['executionCount'] });
    expect(refused.isError).toBe(true);
    expect(refused.content[0].text).toContain('executionCount');
    const full = body(await search(page).handler({ query: 'test', format: 'full', fields: ['executionCount'] }));
    expect(full.definitions).toEqual([{ executionCount: 5 }]);
  });

  it('format full returns the SDK page unchanged, metadata included', async () => {
    expect(body(await search(page).handler({ query: 'test', format: 'full' }))).toEqual(page);
  });

  it('an empty page is a valid compact envelope', async () => {
    const out = body(await search({ definitions: [], total: 0, limit: 20, offset: 0, hasMore: false }).handler({ query: 'none' }));
    expect(out).toEqual({ definitions: [], total: 0, limit: 20, offset: 0, hasMore: false, format: 'compact' });
  });
});
