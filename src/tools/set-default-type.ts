/**
 * set_default_type tool
 *
 * Set or clear a session-level default for the `type` parameter.
 * When set, definition tools use this type when `type` is omitted; an explicit `type` overrides it.
 * It is injected into every tool's arguments, so list/search `type` filters pick it up too.
 * Omit `type` to clear the default.
 */

import { z } from 'zod';
import { DefinitionTypeSchema, type McpServerToolRegistration } from '../types/index.js';
import { setDefaultType, getSessionState } from '../utils/session-state.js';
import { createSuccessResponse, type McpToolResponse } from '../types/index.js';
import { mapZodErrorToMcp } from '../client/sdk-error-mapper.js';

const SetDefaultTypeSchema = z.object({
  type: DefinitionTypeSchema.optional().describe('Definition type to use as the session default (agent, command, workflow, pipeline). Omit to clear the default.'),
});

export function registerSetDefaultTypeTool(server: McpServerToolRegistration): void {
  server.tool(
    'set_default_type',
    'Set or clear a session-level default for the `type` parameter. When set, definition tools use it whenever `type` is omitted, and an explicit `type` overrides it. It is also applied as the `type` filter of list_definitions and search_definitions, and there is then no way to list or search all types until the default is cleared. Omit `type` to clear the default.',
    SetDefaultTypeSchema.shape,
    (args: unknown): Promise<McpToolResponse> => {
      try {
        const input = SetDefaultTypeSchema.parse(args);
        setDefaultType(input.type);
        return Promise.resolve(createSuccessResponse(getSessionState()));
      } catch (error) {
        if (error instanceof z.ZodError) {
          return Promise.resolve(mapZodErrorToMcp(error, 'set_default_type'));
        }
        throw error;
      }
    }
  );
}
