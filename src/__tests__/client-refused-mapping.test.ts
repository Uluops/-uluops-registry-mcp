/**
 * registry-sdk 0.66.0 / sdk-core 0.24.0: a refusal made before sending maps as ClientRefusedError
 * ("nothing was sent", applied: false), never with the API-rejection wording. Unmocked, unlike
 * sdk-error-mapper.test.ts: the real RegistryClient and error classes flow through the mapper.
 */
import { describe, it, expect } from 'vitest';
import { RegistryClient } from '@uluops/registry-sdk';
import { ValidationError } from '@uluops/registry-sdk/errors';
import { createErrorFromStatus } from '@uluops/sdk-core/errors';
import { mapSdkErrorToMcp, extractErrorContext } from '../client/sdk-error-mapper.js';

const payload = (r: { content: Array<{ text?: string }> }) => JSON.parse(r.content[0]?.text ?? '{}') as Record<string, unknown>;
const client = () => new RegistryClient({ apiKey: 'ulr_' + 'a'.repeat(32), baseUrl: 'https://registry.example.com/api/v1/registry' });

describe('ClientRefusedError mapping', () => {
  it('a refused argument says nothing was sent, not that the API rejected it', async () => {
    const e = await client().languages.get('').then(() => undefined, (x: unknown) => x);
    const p = payload(mapSdkErrorToMcp(e, 'get_language'));
    expect(p['error_type']).toBe('ClientRefusedError');
    expect(p['code']).toBe('CLIENT_REFUSED');
    expect(p['applied']).toBe(false);
    expect(p['suggestion']).toContain('Nothing was sent');
    expect(p['suggestion']).not.toContain('tool schema');
    expect(p).not.toHaveProperty('request_id');
  });

  it('a dot-segment path argument maps the same way', async () => {
    const e = await client().languages.get('..').then(() => undefined, (x: unknown) => x);
    const p = payload(mapSdkErrorToMcp(e));
    expect(p['error_type']).toBe('ClientRefusedError');
    expect(p['applied']).toBe(false);
    expect(p['suggestion']).toContain('Nothing was sent');
  });

  it('a SERVER response carrying code CLIENT_REFUSED is not reported as never sent', () => {
    for (const status of [400, 409, 422, 500]) {
      const p = payload(mapSdkErrorToMcp(createErrorFromStatus(status, 'x', 'CLIENT_REFUSED', undefined, 'req-1'), 'publish_definition'));
      expect({ status, type: p['error_type'] }).not.toEqual({ status, type: 'ClientRefusedError' });
      expect(p['applied']).toBeUndefined();
    }
  });

  it('an API 400 keeps the schema wording', () => {
    const p = payload(mapSdkErrorToMcp(new ValidationError('Validation failed', undefined, 'req-1')));
    expect(p['error_type']).toBe('ValidationError');
    expect(p['suggestion']).toContain('tool schema');
  });
});

describe('extractErrorContext (batch_publish per-item failures)', () => {
  it('a refused item carries the never-sent signal', async () => {
    const e = await client().languages.get('').then(() => undefined, (x: unknown) => x);
    const ctx = extractErrorContext(e);
    expect(ctx.error_type).toBe('ClientRefusedError');
    expect(ctx.applied).toBe(false);
  });

  it('a server 400 carrying CLIENT_REFUSED does not', () => {
    const ctx = extractErrorContext(createErrorFromStatus(400, 'x', 'CLIENT_REFUSED', undefined, 'req-1'));
    expect(ctx.applied).toBeUndefined();
    expect(ctx.error_type).toBeUndefined();
  });
});

// mcp-distribution spec §8.5 (review run #7): a definition out of this key's sight answers 404 too,
// and the discovery tools cannot show it, so the suggestion says so; other resources keep the plain hint.
describe('not-found suggestion and visibility', () => {
  it('a definition 404 says out-of-sight definitions also answer not found', () => {
    const p = payload(mapSdkErrorToMcp(createErrorFromStatus(404, "Definition 'agent/x' not found", 'NOT_FOUND', undefined, 'req-1'), 'get_definition'));
    expect(String(p['suggestion'])).toContain('call list_definitions or search_definitions');
    expect(String(p['suggestion'])).toContain('private or unlisted in an org this API key does not act for');
  });
  it('a model 404 does not carry the definition visibility sentence', () => {
    const p = payload(mapSdkErrorToMcp(createErrorFromStatus(404, "Model 'y' not found", 'NOT_FOUND', undefined, 'req-1'), 'get_model'));
    expect(String(p['suggestion'])).toContain('list_models');
    expect(String(p['suggestion'])).not.toContain('does not act for');
  });
});
