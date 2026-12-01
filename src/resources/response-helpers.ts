/**
 * Shared response helpers for MCP resources
 */

import type { ResourceResponse } from '../types/index.js';
import { sanitizeErrorMessage } from '../client/sdk-error-mapper.js';

export const DEFAULT_RESOURCE_TIMEOUT_MS = 15000;

/**
 * Read the RESOURCE_TIMEOUT_MS setting. The name has no ULUOPS_ prefix and is kept as is:
 * renaming it would silently drop the setting for anyone who already uses it. A value that is
 * not a positive whole number used to reach setTimeout as NaN or 0, which fires at once and
 * made every resource read time out; it now falls back to the default and says so.
 */
export function parseResourceTimeout(raw: string | undefined): { value: number; warning?: string } {
  if (raw === undefined || raw.trim() === '') return { value: DEFAULT_RESOURCE_TIMEOUT_MS };
  const trimmed = raw.trim();
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  if (!Number.isSafeInteger(value) || value <= 0) {
    return {
      value: DEFAULT_RESOURCE_TIMEOUT_MS,
      warning: `RESOURCE_TIMEOUT_MS=${JSON.stringify(raw)} is not a positive whole number of milliseconds; using the default ${String(DEFAULT_RESOURCE_TIMEOUT_MS)}.`,
    };
  }
  return { value };
}

const parsedTimeout = parseResourceTimeout(process.env['RESOURCE_TIMEOUT_MS']);
if (parsedTimeout.warning !== undefined) process.stderr.write(`[warn] ${parsedTimeout.warning}\n`);
const RESOURCE_TIMEOUT_MS = parsedTimeout.value;

export function createResourceResponse(uri: string, data: unknown): ResourceResponse {
  return {
    contents: [
      {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function createErrorResourceResponse(uri: string, error: string): ResourceResponse {
  return {
    contents: [
      {
        uri,
        mimeType: 'application/json',
        text: JSON.stringify({ error }),
      },
    ],
  };
}

export async function fetchResourceWithTimeout<T>(
  uri: string,
  fetcher: () => Promise<T>
): Promise<ResourceResponse> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      fetcher(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Resource request timed out'));
        }, RESOURCE_TIMEOUT_MS);
      }),
    ]);
    return createResourceResponse(uri, result);
  } catch (error) {
    const raw = error instanceof Error ? error.message : 'Unknown error';
    // Log for operator visibility — the sanitized response may hide root cause
    console.error(`[resource:${uri}] fetch error: ${raw}`);
    return createErrorResourceResponse(uri, sanitizeErrorMessage(raw));
  } finally {
    clearTimeout(timer);
  }
}
