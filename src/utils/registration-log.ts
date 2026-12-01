/**
 * Records what was actually registered, so the startup log cannot disagree with it.
 *
 * The "connected and ready" log used to carry a hand-written list of tool names grouped by
 * priority tier; it missed archive_definition and all eight analytics tools (36 of 44) and would
 * have missed every tool added since. Wrapping the registration object once and logging what
 * passed through it removes the second copy.
 */

import type { McpServerToolRegistration, McpServerResourceRegistration } from '../types/index.js';

export interface RegistrationRecord {
  tools: string[];
  resources: string[];
}

type Registration = McpServerToolRegistration & McpServerResourceRegistration;

/** Wrap a registration object so every tool name and resource URI registered through it is recorded. */
export function recordRegistrations(
  registration: Registration
): { registration: Registration; record: RegistrationRecord } {
  const record: RegistrationRecord = { tools: [], resources: [] };
  const wrapped: Registration = {
    tool: (name, description, schema, handler) => {
      record.tools.push(name);
      registration.tool(name, description, schema, handler);
    },
    resource: (name, uri, metadataOrHandler, handler) => {
      record.resources.push(uri);
      registration.resource(name, uri, metadataOrHandler, handler);
    },
  };
  return { registration: wrapped, record };
}
