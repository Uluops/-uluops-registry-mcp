import { describe, it, expect, beforeEach } from 'vitest';
import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { registerAllTools } from '../tools/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { DefinitionTypeWithDefaultSchema } from '../types/index.js';
import { setDefaultType } from '../utils/session-state.js';

type Handler = (args: unknown) => Promise<{ content: { text: string }[] }>;

/**
 * The tools that refused a type-less call before the guard became an explicit registration
 * option (468e280 decided it by `description.includes('set_default_type')`). Measured on
 * 468e280, not copied from the source: any change to this list is a behaviour change.
 */
const GUARDED_TOOLS = [
  'get_definition', 'validate_definition', 'render_definition', 'create_definition',
  'update_definition', 'publish_definition', 'deprecate_definition', 'archive_definition',
  'delete_definition', 'update_and_publish', 'list_versions', 'diff_versions',
  'get_dependencies', 'get_dependents', 'get_execution_stats', 'list_forks', 'fork_definition',
  'is_forkable', 'get_fork_lineage', 'record_execution', 'retranslate_definition',
  'upgrade_definition', 'get_effectiveness', 'get_health', 'get_lineage', 'get_evolution',
  'get_translation_analytics', 'compare_effectiveness', 'get_diff_impact',
];

const FILL: Record<string, unknown> = {
  name: 'n', version: '1.0.0', new_name: 'nn', yaml: 'a: b', from: '1.0.0', to: '1.1.0',
  versions: ['1.0.0', '1.1.0'], ids: ['00000000-0000-4000-8000-000000000000'], reason: 'r',
  alias: 'a', provider: 'openai', id: 'x', language_id: 'adl', query: 'abc', status: 'draft',
};

function registerAll(): Map<string, Handler> {
  const handlers = new Map<string, Handler>();
  const shapes = new Map<string, Record<string, z.ZodType>>();
  const server = {
    tool: (n: string, _d: string, s: Record<string, z.ZodType>, h: Handler): void => {
      handlers.set(n, h);
      shapes.set(n, s);
    },
  };
  const client: unknown = new Proxy(function () {}, { get: () => client, apply: () => Promise.resolve({}) });
  registerAllTools(server as never, client as RegistryClient);
  // Wrap so each handler is called with the minimum valid arguments for its own schema.
  const wrapped = new Map<string, Handler>();
  for (const [n, h] of handlers) {
    // set_default_type with no `type` CLEARS the default, which would mask every later tool.
    if (n === 'set_default_type') continue;
    const shape = shapes.get(n) as Record<string, z.ZodType>;
    const args: Record<string, unknown> = { from: '1.0.0', to: '1.1.0' };
    for (const [k, s] of Object.entries(shape)) {
      if (!s.safeParse(undefined).success) args[k] = FILL[k] ?? 'x';
    }
    wrapped.set(n, () => h(args));
  }
  return wrapped;
}

const text = (r: { content: { text: string }[] }): string => r.content.map((c) => c.text).join('|');

describe('missing-type guard', () => {
  beforeEach(() => setDefaultType(undefined));

  it('refuses a type-less call on exactly the tools that refused it before', async () => {
    const guarded: string[] = [];
    for (const [n, h] of registerAll()) {
      if (text(await h({})).includes("Missing 'type'")) guarded.push(n);
    }
    expect(guarded.sort()).toEqual([...GUARDED_TOOLS].sort());
  });

  it('lets every guarded tool through once a session default is set', async () => {
    setDefaultType('agent');
    for (const [n, h] of registerAll()) {
      expect(text(await h({})), n).not.toContain("Missing 'type'");
    }
  });

  it('is decided by the registration option, not by the wording of the type description', async () => {
    const schema = z.object({ type: z.string().optional().describe('no hint here'), name: z.string() });
    const handler = createToolHandler(schema, () => Promise.resolve({}), { toolName: 't', requiresType: true });
    expect(text(await handler({ name: 'n' }))).toContain("Missing 'type'");
  });

  it('does not guard a tool that did not ask, even when its description mentions set_default_type', async () => {
    const schema = z.object({ type: DefinitionTypeWithDefaultSchema, name: z.string() });
    const handler = createToolHandler(schema, () => Promise.resolve({ ok: true }), { toolName: 't' });
    expect(text(await handler({ name: 'n' }))).not.toContain("Missing 'type'");
  });
});
