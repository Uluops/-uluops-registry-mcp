import { describe, it, expect, vi, afterEach } from 'vitest';
import { RegistryClient } from '@uluops/registry-sdk';
import { explainApiKeyError } from '../config/index.js';
import { recordRegistrations } from '../utils/registration-log.js';
import { registerAllTools } from '../tools/index.js';
import { registerAllResources } from '../resources/index.js';
import { toolRegistry } from '../config/tool-registry.js';

describe('short API key error (dx #4)', () => {
  it('tells the user what a key looks like and where to get one', () => {
    let thrown: unknown;
    try {
      new RegistryClient({ apiKey: 'ulr_short' });
    } catch (error) {
      thrown = error;
    }
    expect((thrown as Error).message).toContain('Key too short'); // the SDK's own message is the input
    const explained = explainApiKeyError(thrown) as Error;
    expect(explained.message).toContain('Key too short');
    expect(explained.message).toContain('ulr_');
    expect(explained.message).toContain('https://app.uluops.ai/settings/api-keys');
  });

  it('passes every other error through untouched', () => {
    const other = new Error('Connection refused');
    expect(explainApiKeyError(other)).toBe(other);
    expect(explainApiKeyError('x')).toBe('x');
  });
});

describe('startup log lists what was registered (dx #2)', () => {
  it('records every tool and resource, including the ones the hand-written list missed', () => {
    const calls: string[] = [];
    const base = {
      tool: (name: string): void => { calls.push(name); },
      resource: (): void => undefined,
    };
    const { registration, record } = recordRegistrations(base as never);
    registerAllTools(registration as never, {} as never);
    registerAllResources(registration as never, {} as never);

    // Same tools the server registers, in order, and the same as the security policy covers.
    expect(record.tools).toEqual(calls);
    expect(record.tools).toHaveLength(44);
    expect([...record.tools].sort()).toEqual(toolRegistry.map((t) => t.name).sort());
    // The hand-written list in 468e280 held 36 names and omitted these nine.
    for (const name of [
      'archive_definition', 'get_effectiveness', 'get_health', 'get_ecosystem_overview',
      'get_lineage', 'get_evolution', 'get_translation_analytics', 'compare_effectiveness',
      'get_diff_impact',
    ]) {
      expect(record.tools).toContain(name);
    }
    expect(record.resources.length).toBeGreaterThan(0);
    expect(record.resources.every((u) => u.startsWith('registry://'))).toBe(true);
  });
});

describe('RESOURCE_TIMEOUT_MS (PI #3)', () => {
  afterEach(() => {
    delete process.env['RESOURCE_TIMEOUT_MS'];
    vi.resetModules();
  });

  it.each(['abc', '0', '-5', '1.5', '15s', ''])('falls back to the default for %j', async (raw) => {
    const { parseResourceTimeout, DEFAULT_RESOURCE_TIMEOUT_MS } = await import('../resources/response-helpers.js');
    const parsed = parseResourceTimeout(raw);
    expect(parsed.value).toBe(DEFAULT_RESOURCE_TIMEOUT_MS);
    if (raw !== '') expect(parsed.warning).toContain('RESOURCE_TIMEOUT_MS');
  });

  it('accepts a positive whole number', async () => {
    const { parseResourceTimeout } = await import('../resources/response-helpers.js');
    expect(parseResourceTimeout('2500')).toEqual({ value: 2500 });
    expect(parseResourceTimeout(undefined).warning).toBeUndefined();
  });

  it('a non-numeric value no longer makes every read time out at once', async () => {
    process.env['RESOURCE_TIMEOUT_MS'] = 'abc';
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.resetModules();
    const { fetchResourceWithTimeout } = await import('../resources/response-helpers.js');
    const result = await fetchResourceWithTimeout('registry://x', async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return { ok: true };
    });
    expect(result.contents[0].text).toContain('"ok": true');
    expect(stderr.mock.calls.map((c) => String(c[0])).join('')).toContain('RESOURCE_TIMEOUT_MS');
    stderr.mockRestore();
  });
});
