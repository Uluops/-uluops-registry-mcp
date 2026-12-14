/**
 * Error mapper for converting Registry SDK errors to MCP-safe responses
 *
 * Maps @uluops/registry-sdk error hierarchy to sanitized MCP tool responses.
 * Credential redaction delegated to @uluops/sdk-core's sanitizeString().
 */

import {
  isRegistryApiError,
  isNotFoundError,
  isRateLimitError,
  isValidationError,
  UnauthorizedError,
  ForbiddenError,
  isConflictError,
  isUnprocessableError,
} from '@uluops/registry-sdk/errors';
import { sanitizeString } from '@uluops/sdk-core';
import type { ZodError } from 'zod';
import type { McpToolResponse } from '../types/index.js';
import { toolRegistry } from '../config/tool-registry.js';

/**
 * Sanitize an error message for safe client exposure.
 * Delegates to @uluops/sdk-core's sanitizeString() for credential redaction
 * and truncation.
 */
export const sanitizeErrorMessage = sanitizeString;

function responseFieldErrors(details: Record<string, unknown> | undefined): Array<{ path: Array<string | number>; message: string }> {
  const issues = details?.['issues'];
  if (!Array.isArray(issues)) return [];
  return issues.slice(0, 20).filter((issue): issue is Record<string, unknown> =>
    typeof issue === 'object' && issue !== null,
  ).map((issue) => ({
    path: Array.isArray(issue['path'])
      ? issue['path'].slice(0, 10).filter((part): part is string | number => typeof part === 'string' || typeof part === 'number').map((part) => typeof part === 'string' ? sanitizeErrorMessage(part) : part)
      : [],
    message: sanitizeErrorMessage(typeof issue['message'] === 'string' ? issue['message'] : 'Invalid response field'),
  }));
}

/** Safely extract a message from an unknown error value */
function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return fallback;
}

/** Extract HTTP status code from SDK errors when available */
function getStatusCode(error: unknown): number | undefined {
  if (error !== null && typeof error === 'object' && 'statusCode' in error) {
    return (error as { statusCode: number }).statusCode;
  }
  return undefined;
}

/**
 * Validate that a server-supplied URL is safe to embed in MCP responses.
 *
 * The 402 handler embeds `upgradeUrl` from the API response into MCP text
 * that AI agents read as context. A compromised or attacker-controlled API
 * could emit `javascript:`, `data:`, or untrusted-host URLs as prompt-
 * injection bait. This guard restricts the embedded URL to:
 *   - https:// only (no javascript:/data:/file:/http:)
 *   - hosts ending in `.uluops.ai` or the apex `uluops.ai`
 *
 * Mirrors the SSRF defense in config/index.ts for symmetry — outgoing
 * payload URLs face the same trust constraints as incoming registry URLs.
 */
function isSafeUpgradeUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'uluops.ai') return true;
  if (hostname.endsWith('.uluops.ai')) return true;
  return false;
}

/**
 * RG5 envelope parity with the tracker MCP: every error response carries
 * `error_type`, `tool` (when known), and a `suggestion` — the registry's
 * messages were already the better-written half of the product ("Cannot
 * delete published definition ... Deprecate it first."), but the guidance
 * lived only in prose. These fields make it structured, so an agent working
 * across both servers can branch on one contract.
 */
const ERROR_SUGGESTIONS: Record<string, string> = {
  NotFoundError: 'Verify the resource ID/name exists. Use a list or search tool to find valid identifiers.',
  RateLimitError: 'Wait for the retry_after period, then retry.',
  ValidationError: 'Check parameter types and required fields against the tool schema.',
  // registry-sdk >= 0.66.0 / sdk-core >= 0.24.0: refused before sending. Inside a tool call this is
  // an argument the SDK will not send: its own checks (name, version, type, limit, ...) or a path
  // value of "." / "..". Configuration refusals happen when the client is built at startup.
  ClientRefusedError:
    'Nothing was sent to the registry: this MCP server refused the argument named in the message before ' +
    'the request. Fix that argument (the message says what it must be); an id or name of "." or ".." ' +
    'cannot address a resource. Retrying with the same value fails the same way.',
  UnauthorizedError: 'Verify ULUOPS_API_KEY is set to a valid ulr_* key. Manage keys at https://app.uluops.ai/settings/api-keys.',
  // 403 is access/scope/role, NOT tier — genuine tier limits surface as 402.
  ForbiddenError: 'Access denied. The target may not exist, may belong to another org, or your key may lack the required scope/role — verify the id(s), the org context, and your key permissions before assuming a tier limit.',
  ConflictError: 'Conflict — often a version that already exists. If the response carries nextAvailable, publish that version instead.',
  UnprocessableError: 'The request is well-formed but cannot be processed. Check business logic constraints (definition state, lifecycle rules).',
};

/**
 * 404 remedies are resource-keyed, naming the discovery tool (tracker T7
 * pattern). The registry's NotFoundError messages name the resource
 * ("Definition 'agent/x' not found", "Model 'y' not found") — key on it.
 */
const NOT_FOUND_DISCOVERY_TOOLS: Array<[RegExp, string]> = [
  [/\bdefinition\b/i, 'list_definitions or search_definitions'],
  [/\bmodel\b/i, 'list_models'],
  [/\bprovider\b/i, 'list_providers'],
  [/\balias\b/i, 'list_aliases'],
  [/\bversion\b/i, 'list_versions'],
  [/\blanguage\b/i, 'list_languages'],
  [/\bfork\b/i, 'list_forks'],
  [/\buser\b/i, 'batch_users'],
];

function notFoundSuggestion(message: string): string {
  for (const [pattern, tool] of NOT_FOUND_DISCOVERY_TOOLS) {
    if (pattern.test(message)) {
      // A definition can exist out of this key's sight and still answer 404 (VISIBILITY_NOTE); the
      // discovery tools cannot show it either, so say so instead of only sending Claude to search.
      return tool.includes('search_definitions')
        ? `Verify the resource ID/name exists — call ${tool} to find valid identifiers. A definition that is private or unlisted in an org this API key does not act for also answers not found and does not appear in those tools.`
        : `Verify the resource ID/name exists — call ${tool} to find valid identifiers.`;
    }
  }
  return ERROR_SUGGESTIONS['NotFoundError'] as string;
}

function getErrorTypeName(error: unknown): string {
  // Prefer the `name` property over `constructor.name`: SDK error classes set
  // both to the same string, but `name` survives dual-package class-identity
  // splits (a nested sdk-core copy has different constructors, same names).
  if (error instanceof Error) {
    return error.name !== '' && error.name !== 'Error' ? error.name : error.constructor.name;
  }
  return 'unknown';
}

/** Build a structured error response with optional metadata */
function buildErrorResponse(
  message: string,
  metadata?: Record<string, unknown>,
): McpToolResponse {
  const payload: Record<string, unknown> = { error: message };
  if (metadata) {
    Object.assign(payload, metadata);
  }
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    isError: true,
  };
}

export interface ExtractedErrorContext {
  /** Sanitized human-readable message. */
  message: string;
  /** HTTP status code if available on the SDK error. */
  status?: number;
  /** ClientRefusedError only: the item was refused before sending, so nothing was applied. */
  error_type?: 'ClientRefusedError';
  applied?: false;
  /** 402-only: tier required for access. */
  required_tier?: string;
  /** 402-only: caller's current tier. */
  current_tier?: string;
  /** 402-only: definition reference. */
  definition?: { type?: string; name?: string };
  /** 402-only: upgrade URL (mcp-source-tagged). */
  upgrade_url?: string;
  /** 409-only: next available version hint. */
  nextAvailable?: unknown;
  /** 429-only: server-recommended retry delay in seconds. */
  retry_after?: number;
}

/**
 * Extract the same structured-error fields as `mapSdkErrorToMcp` produces,
 * but without wrapping them in an `McpToolResponse`. Useful inside batch
 * loops where each per-item failure should embed the rich error context
 * (402 upgrade URL, 429 retry-after, 409 nextAvailable) into the parent
 * response rather than producing one MCP error envelope per failure.
 */
export function extractErrorContext(error: unknown): ExtractedErrorContext {
  const status = getStatusCode(error);

  // Same signal as mapSdkErrorToMcp's ClientRefusedError branch, so a batch item refused before
  // sending reads like the single-call tool would (tier-2 review 2026-12-13). Matched by name.
  if (getErrorTypeName(error) === 'ClientRefusedError') {
    return {
      message: sanitizeErrorMessage(getErrorMessage(error, 'Refused before sending')),
      ...(status !== undefined ? { status } : {}),
      error_type: 'ClientRefusedError',
      applied: false,
    };
  }

  if (status === 402) {
    const details = (error as { details?: Record<string, unknown> }).details ?? {};
    const requiredTier = typeof details['requiredTier'] === 'string' ? details['requiredTier'] : undefined;
    const currentTier = typeof details['currentTier'] === 'string' ? details['currentTier'] : undefined;
    const def = (details['definition'] !== null && typeof details['definition'] === 'object')
      ? details['definition'] as { type?: string; name?: string }
      : undefined;
    const rawUpgradeUrl = typeof details['upgradeUrl'] === 'string' ? details['upgradeUrl'] : undefined;
    // Drop server-supplied URLs that don't pass the protocol/host guard.
    // A compromised or attacker-controlled API could emit javascript:/data:
    // or off-domain URLs as prompt-injection bait for the consuming agent.
    const safeUpgradeUrl = rawUpgradeUrl !== undefined && isSafeUpgradeUrl(rawUpgradeUrl)
      ? rawUpgradeUrl
      : undefined;
    const sep = safeUpgradeUrl?.includes('?') === true ? '&' : '?';
    const trackedUrl = safeUpgradeUrl !== undefined ? `${safeUpgradeUrl}${sep}source=mcp` : undefined;
    return {
      message: sanitizeErrorMessage(getErrorMessage(error, 'Subscription required')),
      status,
      ...(requiredTier !== undefined ? { required_tier: requiredTier } : {}),
      ...(currentTier !== undefined ? { current_tier: currentTier } : {}),
      ...(def !== undefined ? { definition: def } : {}),
      ...(trackedUrl !== undefined ? { upgrade_url: trackedUrl } : {}),
    };
  }

  if (isRateLimitError(error)) {
    const details = (error as { details?: Record<string, unknown> }).details ?? {};
    const retryAfter = typeof details['retryAfter'] === 'number' ? details['retryAfter'] : undefined;
    return {
      message: sanitizeErrorMessage(getErrorMessage(error, 'Rate limit exceeded')),
      status,
      ...(retryAfter !== undefined ? { retry_after: retryAfter } : {}),
    };
  }

  if (isConflictError(error)) {
    const details = 'details' in (error as object)
      ? (error as { details?: Record<string, unknown> }).details
      : undefined;
    const nextAvailable = details?.['nextAvailable'];
    return {
      message: sanitizeErrorMessage(getErrorMessage(error, 'Resource conflict')),
      ...(status !== undefined ? { status } : {}),
      ...(nextAvailable !== undefined ? { nextAvailable } : {}),
    };
  }

  return {
    message: sanitizeErrorMessage(getErrorMessage(error, 'Unknown error')),
    ...(status !== undefined ? { status } : {}),
  };
}

/**
 * Map an SDK error to an MCP tool response.
 *
 * Preserves error context including:
 * - Original error messages (with credential redaction only)
 * - HTTP status codes when available
 * - Retry-after information for rate limits
 * - Field-level validation details
 */
export function mapSdkErrorToMcp(error: unknown, toolName?: string): McpToolResponse {
  const statusCode = getStatusCode(error);
  const errorType = getErrorTypeName(error);
  const notFound = isNotFoundError(error);
  // 404 remedies are resource-keyed, naming the discovery tool (tracker T7).
  const suggestion = notFound
    ? notFoundSuggestion(getErrorMessage(error, ''))
    : ERROR_SUGGESTIONS[errorType];
  // Pass the API's cause code through so clients can branch on cause, not
  // just HTTP status (tracker T20 pattern).
  const causeCode = (error as { code?: string }).code;
  const requestId = (error as { requestId?: unknown }).requestId;
  const context: Record<string, unknown> = {
    ...(statusCode !== undefined ? { status: statusCode } : {}),
    error_type: errorType,
    ...(typeof causeCode === 'string' ? { code: causeCode } : {}),
    ...(typeof requestId === 'string' ? { request_id: sanitizeErrorMessage(requestId) } : {}),
    ...(toolName != null ? { tool: toolName } : {}),
    ...(suggestion != null ? { suggestion } : {}),
  };

  if (causeCode === 'UNSUPPORTED_DEFINITION_SEARCH_CONTRACT') {
    return buildErrorResponse(sanitizeErrorMessage(getErrorMessage(error, 'Definition search contract unavailable')), {
      ...context,
      applicationState: 'not_applied',
      suggestion: 'Use a Registry API that advertises definitionSearch name-v1. No keyword fallback was performed; keep the requested match mode and org context.',
    });
  }

  if (toolName === 'upgrade_definition') {
    const details = (error as { details?: Record<string, unknown> }).details;
    if (causeCode === 'RESPONSE_VALIDATION') {
      return buildErrorResponse('Upgrade response did not match the expected contract.', {
        ...context,
        applicationState: 'unknown',
        suggestion: 'Read the definition and list its versions to verify whether the upgrade committed before retrying.',
        fieldErrors: responseFieldErrors(details),
      });
    }
    if (details?.['applicationState'] === 'not_applied') {
      return buildErrorResponse(sanitizeErrorMessage(getErrorMessage(error, 'Upgrade refused')), {
        ...context, applicationState: 'not_applied', reason: details['reason'],
        suggestion: sanitizeErrorMessage(typeof details['recoveryAction'] === 'string' ? details['recoveryAction'] : 'Read the existing definition before choosing another operation.'),
      });
    }
  }

  if (causeCode === 'RESPONSE_VALIDATION') {
    const details = (error as { details?: Record<string, unknown> }).details;
    const isWrite = toolName !== undefined && toolRegistry.some((spec) => spec.name === toolName && spec.sideEffects === 'write');
    return buildErrorResponse('The server answered, but its response did not match the SDK schema.', {
      ...context,
      applicationState: isWrite ? 'unknown' : 'not_applied',
      fieldErrors: responseFieldErrors(details),
      suggestion: isWrite
        ? 'Do not retry this write blind. Read the current definition state first, then report the API/SDK schema mismatch to the operator.'
        : 'Report the API/SDK schema mismatch to the operator; retrying this read will likely fail the same way.',
    });
  }

  if (causeCode === 'INVALID_TRANSITION') {
    const details = (error as { details?: Record<string, unknown> }).details;
    const allowedTransitions = Array.isArray(details?.['allowedTransitions'])
      ? details['allowedTransitions'].filter((value): value is string => typeof value === 'string').slice(0, 10).map((value) => sanitizeErrorMessage(value))
      : [];
    return buildErrorResponse(sanitizeErrorMessage(getErrorMessage(error, 'Invalid lifecycle transition')), {
      ...context, applicationState: 'not_applied', allowedTransitions,
      suggestion: allowedTransitions.length > 0
        ? `This lifecycle transition is unavailable. The allowed next status is ${allowedTransitions.join(' or ')}.`
        : 'This definition is in a terminal lifecycle state; no further transition is available.',
    });
  }

  if (notFound) {
    return buildErrorResponse(
      sanitizeErrorMessage(getErrorMessage(error, 'Resource not found')),
      context,
    );
  }

  if (isRateLimitError(error)) {
    const retryAfter = (error as { retryAfter?: number }).retryAfter;
    const hasRetryAfter = typeof retryAfter === 'number' && retryAfter > 0;
    return buildErrorResponse(
      hasRetryAfter
        ? `Rate limit exceeded. Retry after ${String(retryAfter)} seconds.`
        : 'Rate limit exceeded, please retry later.',
      { ...context, status: 429, ...(hasRetryAfter ? { retry_after_seconds: retryAfter } : {}) },
    );
  }

  // Before isValidationError: ClientRefusedError is its subclass, and that branch speaks of the API's
  // validation. Matched by NAME (survives two sdk-core copies), never by `code`: sdk-core keeps a
  // server's own code, so a response carrying CLIENT_REFUSED could be a write that landed (ops-mcp
  // review, 2026-12-13). Only sdk-core's constructor sets this name.
  if (errorType === 'ClientRefusedError') {
    return buildErrorResponse(sanitizeErrorMessage(getErrorMessage(error, 'Refused before sending')), {
      ...context,
      applied: false,
    });
  }

  if (isValidationError(error)) {
    const details = (error as { details?: Record<string, unknown> }).details;
    const rawErrors = details?.['errors'];
    const fieldErrors = Array.isArray(rawErrors)
      ? rawErrors.slice(0, 20).filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
          .map((item) => ({
            path: sanitizeErrorMessage(typeof item['path'] === 'string' ? item['path'] : '?'),
            message: sanitizeErrorMessage(typeof item['message'] === 'string' ? item['message'] : 'invalid'),
          }))
      : details !== undefined
        ? Object.entries(details).flatMap(([path, messages]) =>
            Array.isArray(messages)
              ? messages.filter((value): value is string => typeof value === 'string').map((value) => ({ path: sanitizeErrorMessage(path), message: sanitizeErrorMessage(value) }))
              : [],
          ).slice(0, 20)
        : [];
    const message = sanitizeErrorMessage(getErrorMessage(error, 'Invalid request parameters'));
    const missing = fieldErrors.map((item) => `${item.path}: ${item.message}`).filter((line) => !message.includes(line));
    return buildErrorResponse(
      message + (missing.length > 0 ? `: ${missing.join('; ')}` : ''),
      { ...context, ...(fieldErrors.length > 0 ? { field_errors: fieldErrors } : {}) },
    );
  }

  if (error instanceof UnauthorizedError) {
    return buildErrorResponse(
      'Authentication required. Verify ULUOPS_API_KEY is set to a valid ulr_* key. Manage keys at https://app.uluops.ai/settings/api-keys.',
      { ...context, status: 401 },
    );
  }

  if (error instanceof ForbiddenError) {
    const message = sanitizeErrorMessage(getErrorMessage(error, 'Access denied'));

    // INSUFFICIENT_SCOPE — a read-scope key attempting a write (per-key
    // scopes, platform authenticate middleware). Nothing about the target or
    // the org is wrong; only the key's scope is (tracker T20 pattern).
    if (causeCode === 'INSUFFICIENT_SCOPE') {
      return buildErrorResponse(message, {
        ...context,
        status: 403,
        suggestion:
          'This API key has read scope and the operation is a write. The target and org are fine — ' +
          'switch to a key minted with write scope (ulu auth api-keys create --scope write).',
      });
    }

    // Role-gated endpoints: code-based when the SDK retains the API's 403
    // code (sdk-core >=0.17), message-matched as fallback for the platform's
    // terse "Requires <role> role" copy (RE-PROBE-02 R16). A user-key caller
    // cannot act on that alone — say whose job the operation is.
    const roleMatch = /^Requires (\w+) role\b/.exec(message);
    const isRoleDenial =
      causeCode === 'INSUFFICIENT_ROLE' || causeCode === 'ROLE_REQUIRED' || roleMatch !== null;
    return buildErrorResponse(message, {
      ...context,
      status: 403,
      ...(isRoleDenial
        ? {
            ...(roleMatch ? { required_role: roleMatch[1] } : {}),
            suggestion:
              'This API key\'s role is below the required role. Role-gated ' +
              'operations are performed by the UluOps runtime or an operator, ' +
              'not by user keys.',
          }
        : {}),
    });
  }

  // 402 Subscription Required — content gating (spec Section 9.2)
  if (statusCode === 402) {
    const details = (error as { details?: Record<string, unknown> }).details ?? {};
    const requiredTier = details.requiredTier as string | undefined;
    const currentTier = details.currentTier as string | undefined;
    const def = details.definition as { type?: string; name?: string } | undefined;
    const rawUpgradeUrl = details.upgradeUrl as string | undefined;
    // Restrict the embedded URL to https://*.uluops.ai to prevent
    // server-controlled prompt-injection bait reaching the agent's context.
    const safeUpgradeUrl = rawUpgradeUrl !== undefined && isSafeUpgradeUrl(rawUpgradeUrl)
      ? rawUpgradeUrl
      : undefined;
    const sep = safeUpgradeUrl?.includes('?') === true ? '&' : '?';
    const trackedUrl = safeUpgradeUrl !== undefined ? `${safeUpgradeUrl}${sep}source=mcp` : undefined;

    const defLabel = def?.name !== undefined && def.name !== ''
      ? `${def.type ?? 'definition'}/${def.name}`
      : 'this definition';
    const tierLabel = requiredTier !== undefined && requiredTier !== ''
      ? ` Requires ${requiredTier} tier or higher.`
      : '';
    const currentLabel = currentTier !== undefined && currentTier !== ''
      ? ` Your current tier: ${currentTier}.`
      : '';

    return buildErrorResponse(
      `Subscription required to access ${defLabel}.${tierLabel}${currentLabel}` +
      (trackedUrl !== undefined ? ` Upgrade: ${trackedUrl}` : ''),
      {
        ...context,
        status: 402,
        suggestion:
          'This is a subscription-tier limit, not a permissions problem — the key and target are fine. ' +
          "Upgrade the org's plan to access this definition.",
        ...(requiredTier !== undefined && requiredTier !== '' ? { required_tier: requiredTier } : {}),
        ...(currentTier !== undefined && currentTier !== '' ? { current_tier: currentTier } : {}),
        ...(def !== undefined ? { definition: def } : {}),
        ...(trackedUrl !== undefined ? { upgrade_url: trackedUrl } : {}),
      },
    );
  }

  if (isConflictError(error)) {
    // Extract details (e.g. nextAvailable version) from SDK ConflictError
    const details = 'details' in error
      ? (error as { details?: Record<string, unknown> }).details
      : undefined;
    const nextAvailable = details?.nextAvailable;
    if (causeCode === 'DELETE_BLOCKED' || details?.['reason'] === 'definition_has_blockers') {
      const recoveryAction = typeof details?.['recoveryAction'] === 'string'
        ? sanitizeErrorMessage(details['recoveryAction'])
        : 'Read the definition state and resolve its references before deleting it.';
      return buildErrorResponse(sanitizeErrorMessage(getErrorMessage(error, 'Definition delete blocked')), {
        ...context, applicationState: 'not_applied', blockingResources: { present: true },
        suggestion: recoveryAction,
      });
    }
    return buildErrorResponse(
      sanitizeErrorMessage(getErrorMessage(error, 'Resource conflict')),
      {
        ...context,
        ...(nextAvailable !== undefined && nextAvailable !== null ? { nextAvailable } : {}),
      },
    );
  }

  if (isUnprocessableError(error)) {
    if (toolName === 'render_definition' && /Unknown target\b/i.test(getErrorMessage(error, ''))) {
      return buildErrorResponse(sanitizeErrorMessage(getErrorMessage(error, 'Unknown render target')), {
        ...context,
        suggestion: 'Choose a render target from the available targets listed in the error.',
      });
    }
    return buildErrorResponse(
      sanitizeErrorMessage(getErrorMessage(error, 'Unprocessable request')),
      context,
    );
  }

  if (isRegistryApiError(error)) {
    return buildErrorResponse(
      sanitizeErrorMessage(getErrorMessage(error, 'Internal server error')),
      context,
    );
  }

  if (error instanceof Error) {
    return buildErrorResponse(sanitizeErrorMessage(error.message), context);
  }

  return buildErrorResponse('An unexpected error occurred', context);
}

/**
 * Map a Zod validation error to an MCP tool response.
 * Shows all validation errors with field paths and expected values.
 */
/**
 * zod 4 exports two error classes: `ZodError`, which does NOT extend `Error`, and `ZodRealError`,
 * which does and is what `.parse()` throws. A hand-built `new ZodError([...])` is therefore not
 * `instanceof Error`; it carries zod's trait set instead (same recognition as the APIs'
 * `utils/zod-errors.ts`, zod-4 train T5a).
 */
function isZodErrorShape(error: unknown): error is ZodError {
  if (typeof error !== 'object' || error === null || !('issues' in error)) return false;
  if (error instanceof Error) return true;
  const traits = (error as { _zod?: { traits?: unknown } })._zod?.traits;
  return traits instanceof Set && traits.has('ZodError');
}

export function mapZodErrorToMcp(error: unknown, toolName?: string): McpToolResponse {
  let message = 'Invalid input parameters';

  if (isZodErrorShape(error)) {
    const zodError = error;
    const details = zodError.issues
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join('; ');
    const count = zodError.issues.length;
    message = `Validation failed (${String(count)} error${count > 1 ? 's' : ''}): ${details}`;
  }

  return buildErrorResponse(message, {
    status: 400,
    error_type: 'ZodValidationError',
    ...(toolName != null ? { tool: toolName } : {}),
    suggestion: 'Check parameter types and required fields against the tool schema.',
  });
}
