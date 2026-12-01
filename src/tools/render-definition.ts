/**
 * render_definition tool
 *
 * Get rendered markdown for a definition.
 * Optionally write the markdown directly to a file via output_path.
 */

import { getDefaultType } from '../utils/session-state.js';
import { writeFile, mkdir, lstat, access, realpath } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';
import { z } from 'zod';
import type { RegistryClient } from '@uluops/registry-sdk';
import {
  DefinitionTypeWithDefaultSchema,
  type McpServerToolRegistration,
  createSuccessResponse,
  createErrorResponse,
} from '../types/index.js';
import { createToolHandler } from '../utils/tool-handler.js';
import { mapSdkErrorToMcp, mapZodErrorToMcp } from '../client/sdk-error-mapper.js';
import { NAME } from './field-descriptions.js';

/**
 * Get the base directory for output_path containment.
 * Resolved paths must start with this directory to prevent path traversal (CWE-22).
 * Defaults to cwd if OUTPUT_BASE_DIR is not set.
 * Evaluated per-call so env var changes (e.g., in tests) take effect.
 */
function getOutputBaseDir(): string {
  return resolve(process.env['OUTPUT_BASE_DIR'] ?? process.cwd());
}

export const RenderDefinitionInputSchema = z.object({
  type: DefinitionTypeWithDefaultSchema,
  name: z.string().min(1).describe(NAME),
  version: z.string().min(1).default('latest').describe('Semantic version, or "latest" (the default). Only this tool accepts the literal "latest".'),
  render_profile: z
    .enum(['core', 'uluops-full'])
    .describe("Render profile. Defaults to 'uluops-full', the full prompt the registry stores. 'core' is declared-only: it renders only what the definition declares, with no factory-supplied output contract, scoring instruction or tone (registry on definition-factory >= 0.81.0). The result reports renderStack and, for agents, resolvedProfile, scaffolding and declaredOutputShape.")
    .optional(),
  target: z
    .string()
    .min(1)
    .describe('Target harness format (e.g., opencode, codex, gemini). Omit for canonical Claude Code output.')
    .optional(),
  model: z
    .string()
    .min(1)
    .describe('Model override for target envelope (e.g., gpt-5.3, gemini-3-preview).')
    .optional(),
  output_path: z
    .string()
    .min(1)
    .describe('Write rendered output to this file path instead of returning it in the response. Written on the MCP server host\'s filesystem, not the caller\'s. Must stay within OUTPUT_BASE_DIR (defaults to the server process cwd); relative paths resolve from that cwd. Symlink paths are refused. Remote callers should omit this and take the rendered output from the response.')
    .optional(),
  overwrite: z
    .boolean()
    .describe('When true, allow output_path to overwrite an existing file. Defaults to false — an existing file at output_path produces an error response rather than being silently replaced.')
    .default(false),
});

export function registerRenderDefinitionTool(
  server: McpServerToolRegistration,
  registryClient: RegistryClient
): void {
  const baseHandler = createToolHandler(RenderDefinitionInputSchema, async (n) => {
    const effectiveRenderProfile = n.renderProfile ?? 'uluops-full';
    const result = await registryClient.render.get(n.type, n.name, n.version, {
      target: n.target,
      model: n.model,
      renderProfile: effectiveRenderProfile,
    });
    return {
      ...result,
      renderProfile: result.renderProfile ?? effectiveRenderProfile,
    };
  }, { toolName: 'render_definition', requiresType: true });

  server.tool(
    'render_definition',
    'Get the rendered runtime output for a definition version. version defaults to "latest", a literal only this tool accepts. Use target to render for a specific harness (opencode, codex, gemini). Use output_path to write on the MCP server host within OUTPUT_BASE_DIR (default: server cwd); omit it for inline output. File results retain rendering metadata and warnings.',
    RenderDefinitionInputSchema.shape,
    async (args: unknown) => {
      const parsed = RenderDefinitionInputSchema.safeParse(args);
      // RG4: this tool parses its own input, so resolve the session default
      // here (the shared handler guard does it for createToolHandler tools).
      const resolvedType = parsed.success ? (parsed.data.type ?? getDefaultType()) : undefined;
      if (parsed.success && resolvedType === undefined) {
        return createErrorResponse(
          "Missing 'type': pass it explicitly (agent, command, workflow, pipeline) or set a session default first with set_default_type.",
        );
      }
      if (!parsed.success || parsed.data.output_path === undefined) {
        return baseHandler(args);
      }

      try {
        // Validate output_path stays within OUTPUT_BASE_DIR
        const outputBaseDir = getOutputBaseDir();
        const absPath = resolve(parsed.data.output_path);
        if (!absPath.startsWith(outputBaseDir + '/') && absPath !== outputBaseDir) {
          return createErrorResponse(
            `output_path must resolve within ${outputBaseDir} — got ${absPath}`
          );
        }

        // The configured root may itself use a host alias (e.g., /tmp on macOS).
        // Compare physical paths against that root after creating the parent.
        const realBaseDir = await realpath(outputBaseDir);

        // Reject symlinks in output path to prevent symlink-following writes (CWE-59)
        const pathStat = await lstat(absPath).catch(() => null);
        if (pathStat?.isSymbolicLink() === true) {
          return createErrorResponse('output_path must not be a symbolic link');
        }

        // Refuse to silently overwrite an existing regular file unless the
        // caller has opted in with overwrite: true. Default-deny matches
        // `cp --no-clobber` semantics and prevents agent-driven hallucinated
        // paths from destroying user work without a clear signal.
        if (!parsed.data.overwrite) {
          const exists = await access(absPath).then(() => true).catch(() => false);
          if (exists) {
            return createErrorResponse(
              `output_path '${absPath}' already exists. Pass overwrite: true to replace it.`,
            );
          }
        }

        // Verify no symlink in ancestor directories resolves outside the base dir
        const rel = relative(outputBaseDir, absPath);
        const segments = rel.split('/');
        let walkPath = outputBaseDir;
        for (const seg of segments.slice(0, -1)) {
          walkPath = resolve(walkPath, seg);
          const segStat = await lstat(walkPath).catch(() => null);
          if (segStat?.isSymbolicLink() === true) {
            return createErrorResponse('output_path contains a symbolic link in its directory path');
          }
        }

        // Narrow for the compiler: undefined resolvedType was either rejected
        // above (no session default) or delegated to baseHandler (parse failure).
        if (resolvedType === undefined) {
          return await baseHandler(args);
        }

        const result = await registryClient.render.get(
          resolvedType,
          parsed.data.name,
          parsed.data.version,
          { target: parsed.data.target, model: parsed.data.model, renderProfile: parsed.data.render_profile ?? 'uluops-full' },
        );

        // SDK RenderResult guarantees markdown: string
        const { markdown, ...metadata } = result;
        if (typeof markdown !== 'string') {
          return createErrorResponse(
            'Render result missing markdown field — cannot write to file.'
          );
        }

        await mkdir(dirname(absPath), { recursive: true });
        const realParent = await realpath(dirname(absPath));
        const realOutput = resolve(realParent, relative(dirname(absPath), absPath));
        if (!realOutput.startsWith(realBaseDir + '/') && realOutput !== realBaseDir) {
          return createErrorResponse('output_path resolves outside the allowed root via symlink');
        }
        await writeFile(absPath, markdown, { encoding: 'utf-8', flag: parsed.data.overwrite ? 'w' : 'wx' });

        return createSuccessResponse({
          ...metadata,
          success: true,
          output_path: absPath,
          bytes: Buffer.byteLength(markdown, 'utf-8'),
          renderProfile: result.renderProfile ?? parsed.data.render_profile ?? 'uluops-full',
        });
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
          return createErrorResponse('output_path already exists. Pass overwrite: true to replace it.');
        }
        if (error instanceof z.ZodError) {
          return mapZodErrorToMcp(error);
        }
        return mapSdkErrorToMcp(error);
      }
    }
  );
}
