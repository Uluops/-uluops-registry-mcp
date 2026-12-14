import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import { registerAllTools } from '../tools/index.js';
import { VISIBILITY_NOTE } from '../tools/field-descriptions.js';

type Registered = { description: string; shape: Record<string, z.ZodType> };

function registerAll(): Map<string, Registered> {
  const tools = new Map<string, Registered>();
  const server = {
    tool: (name: string, description: string, shape: Record<string, z.ZodType>): void => {
      tools.set(name, { description, shape });
    },
  };
  registerAllTools(server as never, {} as RegistryClient);
  return tools;
}

const tools = registerAll();

/** What `tools/list` shows a model: the description in the generated JSON Schema. */
function described(tool: string): Record<string, string | undefined> {
  const json = z.toJSONSchema(z.object((tools.get(tool) as Registered).shape), { io: 'input' }) as {
    properties: Record<string, { description?: string }>;
  };
  return Object.fromEntries(Object.entries(json.properties).map(([k, v]) => [k, v.description]));
}
const desc = (tool: string): string => tools.get(tool)?.description ?? '';

describe('every input field is described (docs #1)', () => {
  it('registers the tools', () => {
    expect(tools.size).toBe(44);
  });

  it('gives every top-level input field a description', () => {
    const missing: string[] = [];
    for (const name of tools.keys()) {
      for (const [field, text] of Object.entries(described(name))) {
        if (text === undefined || text.trim() === '') missing.push(`${name}.${field}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('describes the batch_publish item fields too', () => {
    const json = z.toJSONSchema(z.object((tools.get('batch_publish') as Registered).shape), { io: 'input' }) as {
      properties: { definitions: { items: { properties: Record<string, { description?: string }> } } };
    };
    const item = json.properties.definitions.items.properties;
    expect(Object.keys(item).sort()).toEqual(['name', 'type', 'version']);
    for (const [field, schema] of Object.entries(item)) {
      expect(schema.description, field).toBeTruthy();
    }
  });
});

describe('omitted version (CGC-5)', () => {
  it.each([
    'get_effectiveness', 'get_health', 'list_forks', 'is_forkable', 'get_fork_lineage',
    'get_execution_stats', 'get_dependencies', 'get_dependents',
  ])('%s says what omission selects, not "latest published"', (tool) => {
    const text = desc(tool);
    expect(text).toMatch(/published head/);
    expect(text).toMatch(/deprecated or archived/);
    expect(text).not.toMatch(/latest published/i);
    expect(text).not.toMatch(/defaults to latest/i);
  });

  it('render_definition is the one tool that says it accepts "latest"', () => {
    expect(desc('render_definition')).toMatch(/only this tool accepts/);
  });
});

describe('tier is not the subscription tier (CGC-6)', () => {
  it('update_definition.tier names the endorsement tier and the 402 confusion', () => {
    const tier = described('update_definition')['tier'] ?? '';
    expect(tier).toContain('endorsement tier');
    expect(tier).toContain('not the subscription tier');
  });
});

describe('archive is described by what the code does (CGC-7)', () => {
  it('has no "terminal" and no "resolvable by ID"; says it can still be deleted', () => {
    const text = desc('archive_definition');
    expect(text).not.toMatch(/terminal/i);
    expect(text).not.toMatch(/by ID/);
    expect(text).toMatch(/still resolvable by type, name and version/);
    expect(text).toMatch(/can still be deleted/);
  });
});

describe('org resolution is on the tool descriptions (CGC-2)', () => {
  it.each(['list_definitions', 'get_definition', 'update_definition', 'delete_definition'])('%s', (tool) => {
    expect(desc(tool)).toContain('first published it');
    expect(desc(tool)).toContain('ULUOPS_ORG_SLUG');
    expect(desc(tool)).toContain('namespace');
  });

  it('fork_definition says the fork goes into the ULUOPS_ORG_SLUG org', () => {
    expect(desc('fork_definition')).toMatch(/fork itself goes into the org in ULUOPS_ORG_SLUG/);
  });
});

describe('session default is stated where it bites (FR-2)', () => {
  it.each(['set_default_type', 'list_definitions', 'search_definitions'])('%s', (tool) => {
    expect(desc(tool)).toMatch(/no way to (list|search|list or search) all types/);
  });

  it('the type filter fields say it too', () => {
    expect(described('list_definitions')['type']).toMatch(/set_default_type/);
    expect(described('search_definitions')['type']).toMatch(/set_default_type/);
  });
});

describe('mutation responses say yaml and runtimeMd are previews (CGC-8)', () => {
  it.each([
    'create_definition', 'update_definition', 'publish_definition', 'deprecate_definition',
    'archive_definition', 'update_and_publish', 'batch_publish',
  ])('%s', (tool) => {
    expect(desc(tool)).toMatch(/replaced by a short preview/);
  });
});

// mcp-distribution spec §8.5: a definition Claude cannot find may be out of this key's sight.
// Asserted against the exported constant, not copied prose, so a rewording cannot drift from it.
describe('visibility note on the discovery tools (§8.5)', () => {
  it.each(['search_definitions', 'list_definitions', 'get_definition'])('%s carries the note exactly once', (tool) => {
    expect(desc(tool).split(VISIBILITY_NOTE)).toHaveLength(2);
  });
  it.each(['search_definitions', 'list_definitions'])('%s still ends with the session-default sentence', (tool) => {
    expect(desc(tool)).toMatch(/until it is cleared\.$/);
  });
  it('names the bound-key case and the name-claim limit (review run #7)', () => {
    expect(VISIBILITY_NOTE).toContain('bound to one org');
    expect(VISIBILITY_NOTE).toContain('unless another org published that name first');
    expect(VISIBILITY_NOTE).not.toContain('add this account');
  });
  it('search_definitions documents its compact default', () => {
    expect(desc('search_definitions')).toContain('compact projection per item by default');
    expect(described('search_definitions').format).toContain("'compact' (default)");
  });
});
