**[UluOps](https://uluops.ai)** · The operations layer for agentic work

UluOps turns agent runs into tracked findings — scored, fingerprinted, and carried forward until they're resolved.

---

# @uluops/registry-mcp

[![npm version](https://img.shields.io/npm/v/@uluops/registry-mcp.svg)](https://www.npmjs.com/package/@uluops/registry-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js Version](https://img.shields.io/node/v/@uluops/registry-mcp)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7+-blue.svg)](https://www.typescriptlang.org/)

MCP (Model Context Protocol) server for the [UluOps](https://uluops.ai) Registry API. Provides **44 tools** and **4 resources** that let Claude Code, OpenCode, Gemini CLI, and other MCP-compatible harnesses browse, create, validate, version, and analyze AI workflow definitions (agents, commands, workflows, pipelines).

Requires Node.js 20.3 or newer. Create an API key at [app.uluops.ai/settings/api-keys](https://app.uluops.ai/settings/api-keys); API keys begin with `ulr_`.

## Contents

- [Quick start](#quick-start)
- [Upgrading](#upgrading)
- [Configuration](#configuration)
- [Which org a name means](#which-org-a-name-means)
- [Design philosophy](#design-philosophy)
- [Quick examples](#quick-examples)
- [Available tools](#available-tools)
  - [Browse, validate and render](#browse-validate-and-render)
  - [Definition management](#definition-management)
  - [Composite workflows](#composite-workflows)
  - [Versions and dependencies](#versions-and-dependencies)
  - [Forks](#forks)
  - [Translation](#translation)
  - [Models and languages](#models-and-languages)
  - [Execution and users](#execution-and-users)
  - [Analytics](#analytics)
  - [Session](#session)
- [Available resources](#available-resources)
- [Reference](#reference)
  - [Rendering](#rendering)
  - [Lifecycle refusals and upgrades](#lifecycle-refusals-and-upgrades)
  - [Search and list semantics](#search-and-list-semantics)
  - [Applicable unified diffs](#applicable-unified-diffs)
  - [Quality metric contracts](#quality-metric-contracts)
  - [Batch user lookup](#batch-user-lookup)
- [Input limits](#input-limits)
- [Rate limiting](#rate-limiting)
- [Development](#development)
- [License](#license)

## Quick start

To check the package without changing your harness configuration, run:

```bash
npx -y @uluops/registry-mcp --version
```

To connect the server, add this block to your harness's MCP config (e.g. `~/.claude.json` for Claude Code, `~/.config/opencode/opencode.json` for OpenCode):

```json
{
  "mcpServers": {
    "uluops-registry": {
      "command": "npx",
      "args": ["-y", "@uluops/registry-mcp"],
      "env": {
        "ULUOPS_API_KEY": "ulr_your-api-key"
      }
    }
  }
}
```

Replace the example value with your API key, then restart your harness. To have your harness configuration written for you, use [@uluops/setup](https://www.npmjs.com/package/@uluops/setup): `npx @uluops/setup`.

## Upgrading

```bash
npm install -g @uluops/registry-mcp@<version>   # or change the version in your harness's `npx` args
```

Read the [CHANGELOG](CHANGELOG.md) for the versions between yours and the target: it says which tool inputs and outputs changed, and why. To roll back, pin the previous version the same way.

## Configuration

All configuration is passed via environment variables in the `env` block. No `.env` file is needed.

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `ULUOPS_API_KEY` | API key (`ulr_` prefix) from [API key settings](https://app.uluops.ai/settings/api-keys), or a session token | Yes | — |
| `ULUOPS_ORG_SLUG` | Org for **definition writes**: sent as `X-Org-Slug` on create, update, publish, deprecate, archive, delete, retranslate, upgrade, and fork (the org the fork goes into). Reads and other calls (validate, render, record execution, user lookups) never carry it, so the marketplace stays readable. **Reads and writes can therefore mean different rows** for the same bare name; see [Which org a name means](#which-org-a-name-means) | No | — |
| `ULUOPS_REGISTRY_URL` | Registry API base URL. Because the API key is sent to this URL on every request, only `*.uluops.ai` and loopback hosts are accepted unless you opt in below | No | production registry (loopback when `NODE_ENV=development`) |
| `ULUOPS_ALLOW_ANY_REGISTRY_HOST` | Set to `1` to accept a `ULUOPS_REGISTRY_URL` host outside `*.uluops.ai` and loopback (a self-hosted or staging registry). The server warns at startup when it is used | No | — |
| `ULUOPS_ALLOW_PRIVATE_REGISTRY` | Set to `1` to accept a private-network or cloud-metadata host. Required in addition to the previous variable for those addresses | No | — |
| `ULUOPS_REGISTRY_TIMEOUT` | Request timeout (ms), 1 to 2147483647 | No | `30000` |
| `ULUOPS_REGISTRY_RETRIES` | Retry attempts | No | `3` |
| `RESOURCE_TIMEOUT_MS` | Timeout (ms) for `registry://` resource reads. A value that is not a positive whole number falls back to the default and logs a warning to stderr. (No `ULUOPS_` prefix: the name predates that convention and is kept so existing settings keep working) | No | `15000` |
| `LOG_LEVEL` | Logging level (`error`, `warn`, `info`, `debug`) | No | `info` |
| `ENABLE_FILE_LOGGING` | Write logs to disk | No | `false` |
| `LOG_DIR` | Log file directory | No | `./logs` |
| `VERBOSE_LOGGING` | Verbose security decision logging | No | `false` |
| `LOG_PERFORMANCE_METRICS` | Log performance metrics | No | `false` |
| `WORKSPACE_DIR` | Base directory for `file_path` containment (CWE-22 protection). A relative `file_path` resolves against the server's working directory, not `WORKSPACE_DIR`, and must still land inside it | No | cwd |
| `OUTPUT_BASE_DIR` | Base directory for `output_path` containment (CWE-22 protection) | No | cwd |

## Which org a name means

Private definitions of the orgs your API key acts for appear in reads (a key bound to one org acts for that org only; see [What you cannot find](#what-you-cannot-find)), and the marketplace stays readable because reads never carry `ULUOPS_ORG_SLUG`. Writes do carry it. Two consequences:

- **A bare name on a read means the org that first published it.** For a name another org published first, a read and a write of it mean different rows. Check `namespace` (`@org/name`, present in compact list and search output) before writing back what you read.
- **A write goes to the `ULUOPS_ORG_SLUG` org**, including the org a fork lands in.

Tool inputs take bare names only; there is no org-qualified input.

## Design philosophy

**Thin client pattern.** This MCP server contains **zero business logic**. All data processing, validation, storage, and rendering are handled by the registry API. The server's sole responsibility is protocol translation between MCP's stdio JSON-RPC and the backend REST API.

## Quick examples

Once configured, your harness can invoke these tools through MCP:

```jsonc
// Browse published definitions
list_definitions({ "type": "agent", "status": "published", "limit": 10 })

// Get a specific definition with its YAML source
get_definition({ "type": "agent", "name": "code-validator", "include_yaml": true })

// Search across all definition types
search_definitions({ "query": "validation", "type": "agent" })
search_definitions({ "query": "code-validator", "match": "exact" })
search_definitions({ "query": "code-", "match": "prefix", "page": 2, "limit": 10, "sort": "name", "order": "asc" })

// Validate YAML before publishing (inline or by file path)
validate_definition({ "type": "agent", "yaml": "..." })
validate_definition({ "type": "agent", "file_path": "/path/to/agent.yaml" })

// Create and publish a definition
create_definition({ "type": "agent", "name": "my-agent", "yaml": "..." })
publish_definition({ "type": "agent", "name": "my-agent", "version": "1.0.0" })

// One-call create-or-update-and-publish
update_and_publish({ "type": "agent", "name": "my-agent", "version": "1.1.0", "yaml": "..." })

// Compare versions in three different formats
diff_versions({ "type": "agent", "name": "code-validator", "from": "1.0.0", "to": "1.1.0" })                  // section summary
diff_versions({ "type": "agent", "name": "code-validator", "from": "1.0.0", "to": "1.1.0", "format": "fields" })  // structural diff + suggested bump
diff_versions({ "type": "agent", "name": "code-validator", "from": "1.0.0", "to": "1.1.0", "format": "unified", "diff_contract": "combined-v1", "full": true }) // patch + exact YAML

// Analytics
get_effectiveness({ "type": "agent", "name": "code-validator", "version": "1.1.0" })
compare_effectiveness({ "type": "agent", "name": "code-validator", "versions": ["1.0.0", "1.1.0"] })
```

`list_definitions` answers with a compact projection per item (illustrative values):

```json
{
  "definitions": [
    {
      "type": "agent",
      "name": "code-validator",
      "namespace": "@ulu-labs/code-validator",
      "version": "1.1.0",
      "status": "published",
      "visibility": "public",
      "description": "Reviews code changes for correctness."
    }
  ],
  "total": 42,
  "limit": 10,
  "offset": 0,
  "hasMore": true,
  "format": "compact"
}
```

Mutation tools (create, update, publish, deprecate, archive, update-and-publish, batch publish) return `yaml` and `runtimeMd` as a short preview with their length; use `get_definition` with `include_yaml` / `include_runtime` for the full text.

## Available tools

Every tool also accepts an optional `fields` array that trims the response to the named fields (for a list, each item), always keeping pagination metadata (`total`, `limit`, `offset`, `hasMore`). A name the response does not have is rejected with the valid names listed; on a write tool the write has already happened, so it is reported as a warning next to the result instead of as an error.

### Browse, validate and render
| Tool | Description |
|------|-------------|
| `list_definitions` | List definitions with filters (type, status, domain, visibility, search, name, match, tags, pagination). `format`: `compact` (default — type, name, namespace, version, status, visibility, description and optional relevance per item), `full` (all catalog fields). See [search and list semantics](#search-and-list-semantics) |
| `get_definition` | Get a single definition by type + name, optionally with YAML / runtime / refs |
| `search_definitions` | Keyword search by default; `match`: `exact`, `prefix`, or `text`. Supports page, limit (default 20, max 100), sort and order. `format`: `compact` (default, the same projection as `list_definitions`), `full` (all catalog fields). See [search and list semantics](#search-and-list-semantics) |
| `list_models` | List AI models with optional filters |
| `resolve_alias` | Resolve an alias (e.g. `sonnet`) to provider + modelId |
| `validate_definition` | Validate YAML without storing (accepts `yaml` or `file_path`) |
| `render_definition` | Get rendered markdown for a definition. `output_path` writes directly to a file. See [rendering](#rendering) |

### Definition management
| Tool | Description |
|------|-------------|
| `create_definition` | Create a new draft definition (accepts `yaml` or `file_path`) |
| `update_definition` | Update a draft definition. If the requested version does not exist and YAML is provided, creates a new draft at that version instead (the YAML's own version line is overwritten). If it is already published, the call is refused: pass the new version number as `version`. Only `yaml`, `visibility` and `provenance` carry over to that new draft; the response lists any other field that was not applied |
| `publish_definition` | Publish a draft definition |
| `deprecate_definition` | Deprecate with reason and optional successor |
| `archive_definition` | Archive a deprecated definition. No further lifecycle transition; the version stays resolvable by type, name and version and can still be deleted |
| `delete_definition` | Delete a definition version, including published, deprecated, or archived versions when no dependents or forks block deletion. See [lifecycle refusals](#lifecycle-refusals-and-upgrades) |

### Composite workflows
| Tool | Description |
|------|-------------|
| `update_and_publish` | Update a definition and publish it in one call. If the requested version does not exist and YAML is provided, creates a draft at that version first, then publishes it. A published version is refused: pass the new version number |
| `batch_publish` | Publish up to 20 definition versions in one call. Continues on individual failures, returns both published and failed items |

### Versions and dependencies
| Tool | Description |
|------|-------------|
| `list_versions` | List all versions of a definition |
| `diff_versions` | Compare two versions. `format`: `sections` (default), `fields` (structural + suggested bump), `unified`. See [applicable unified diffs](#applicable-unified-diffs) |
| `get_dependencies` | Forward dependency graph |
| `get_dependents` | Reverse dependency graph |
| `get_execution_stats` | Execution statistics for a definition version |
| `list_forks` | List forks of a definition |

An omitted `version` selects the published head: the published version or, when none is published, the newest deprecated or archived one (never a draft). Only `render_definition` accepts the literal `latest`.

### Forks
| Tool | Description |
|------|-------------|
| `fork_definition` | Fork a definition version under a new name, into the `ULUOPS_ORG_SLUG` org. Starts at 1.0.0; `display_name` overrides the derived display name |
| `is_forkable` | Check if a definition version can be forked |
| `get_fork_lineage` | Fork ancestry chain |

### Translation
| Tool | Description |
|------|-------------|
| `retranslate_definition` | Retranslate a version in place with the latest translator. The response carries `changed` (false = the work ran and produced identical artifacts) |
| `upgrade_definition` | Upgrade a legacy definition (without storage/translation metadata) to a new major version (accepts `yaml` or `file_path`). See [lifecycle refusals and upgrades](#lifecycle-refusals-and-upgrades) |
| `get_translator_version` | Get current translator version |

### Models and languages
| Tool | Description |
|------|-------------|
| `get_model` | Get specific model details by provider + modelId |
| `list_providers` | List AI providers |
| `list_aliases` | List all model aliases |
| `list_languages` | List supported definition languages (ADL, CDL, WDL, PDL) |
| `get_language` | Get a definition language with its JSON Schema. `format`: `compact` (default — condensed digest sufficient to author a definition, ~50–75% smaller), `full` (complete JSON Schema with patterns, bounds, and examples) |

### Execution and users
| Tool | Description |
|------|-------------|
| `record_execution` | Record a definition execution (idempotent). Admin-only — executions are recorded automatically by the runtime; user keys get a 403 explaining this |
| `get_user` | Get public user profile |
| `batch_users` | Batch user lookup (max 100); optional `format: 'envelope'` returns `{data,foundIds,missingIds}`. See [batch user lookup](#batch-user-lookup) |

### Analytics
| Tool | Description |
|------|-------------|
| `get_effectiveness` | Effectiveness metrics: voter-weighted quality (one actor, one vote) with the `provenance` block — `independent` vs `selfReported` split, confidence label. Agents are score-only (`passRate: null`). **Pools every version** run in the window, whatever `version` you pass; the description and each response carry a pooled-versions caveat |
| `get_health` | Health grade and issue profile for a definition; the pass-rate factor requires 3+ qualifying actors. Derived from `get_effectiveness`, so it **pools every version** too |
| `get_ecosystem_overview` | Ecosystem-wide analytics overview |
| `get_lineage` | Lineage graph for a definition (versions + forks as a tree) |
| `get_evolution` | Version-over-version metrics with trend detection |
| `get_translation_analytics` | Versions grouped by translator version with aggregate metrics |
| `compare_effectiveness` | Compare effectiveness across 2–5 definition versions side-by-side. Optional `quality_contract`: see [quality metric contracts](#quality-metric-contracts) |
| `get_diff_impact` | Structural diff combined with metric deltas between two versions. Optional `quality_contract`: see [quality metric contracts](#quality-metric-contracts) |

### Session
| Tool | Description |
|------|-------------|
| `set_default_type` | Set (or clear) a session-level default for the `type` parameter. When set, definition tools use it whenever `type` is omitted (an explicit `type` overrides it). It is also applied as the `type` filter of `list_definitions` and `search_definitions`, so while it is set those cannot list every type; clear it to do that |

## Available resources

MCP resources provide read-only access to registry data via the `registry://` URI scheme (read them with your harness's resource reader).

| Resource | URI | Description |
|----------|-----|-------------|
| Definitions | `registry://definitions` | Published definitions (up to 100) |
| Models | `registry://models` | AI model catalog |
| Definition types | `registry://definition-types` | Static list: agent, command, workflow, pipeline |
| Providers | `registry://providers` | AI provider list |

## Reference

### Rendering

`render_definition` uses the `uluops-full` render profile when `render_profile` is
omitted: the full prompt the registry stores. `render_profile: "core"` is **declared-only**
(registry on definition-factory ≥ 0.81.0): only what the definition declares, with no
factory-supplied output contract, scoring instruction or tone. Inline and file-write
results report the effective profile.

Results also carry the renderer fields (registry-mcp 0.16.0 or newer):
- `factoryVersion` and `renderStack` (`{ factory, nunjucks, yaml }`);
- for agents, `resolvedProfile`, `scaffolding` and `declaredOutputShape`.

Pin a `core` hash on the definition version plus `renderStack`. `scaffolding: false` means
the render is declared-only.

`output_path` writes on the **MCP server host**, within `OUTPUT_BASE_DIR` (default:
server process cwd). Relative paths resolve from that cwd, even when a different
root is configured. The root must exist; missing directories below it are created.
Paths outside the root and traversal escaping it are refused. Existing symlinks in
the file or directories below the root are checked and refused before rendering. Existing files require `overwrite: true`. Remote clients
should omit `output_path` and consume `markdown` inline.

File responses retain the inline rendering metadata (`target`, `renderProfile`,
`selectedModel`, `promptHash`, `warnings`, and any SDK metadata when supplied) alongside `success`,
`output_path`, and UTF-8 `bytes`; `markdown` is written to disk. Warnings and optional
metadata have the same presence and values as inline output.

```jsonc
// Inline output for remote clients
render_definition({ "type": "agent", "name": "code-validator", "target": "codex" })
// Write beneath the server cwd (or use an absolute path inside OUTPUT_BASE_DIR)
render_definition({ "type": "agent", "name": "code-validator", "target": "codex", "output_path": "output/code-validator.toml" })
// Explicit replacement retains rendering diagnostics
render_definition({ "type": "agent", "name": "code-validator", "target": "codex", "output_path": "output/code-validator.toml", "overwrite": true })
```

### Lifecycle refusals and upgrades

`upgrade_definition` applies to legacy definitions without storage/translation metadata and creates a new major version. Current-format drafts and already translated definitions return a structured refusal with `applicationState: not_applied`, a reason, and recovery guidance. Use publish or retranslate when indicated. These upgrade semantics require Registry API 0.59.4 or newer.

Lifecycle refusals carry `allowedTransitions`. A blocked deletion returns `DELETE_BLOCKED` with `blockingResources: { present: true }` and a specific recovery action; hidden references are not disclosed. A bad render target lists the available targets once.

For any write whose SDK response validation fails (an upgrade included), the result carries `applicationState: unknown`: the write may already have committed. Read the definition and list its versions before retrying.

### Search and list semantics

`list_definitions({ name: 'code-validator' })` defaults to exact identifier matching;
`match: 'prefix'` selects a literal prefix. Identifiers are trimmed and lowercased,
with 1–100 printable ASCII characters before trimming; punctuation, quotes, `%`, `_`, and
backslashes are preserved. `name` cannot combine with `search` or `match: 'text'`.
For `search_definitions`, exact/prefix modes use the required `query` as the name.
Omitting `match` retains existing keyword behavior; explicit `match: 'text'`
requires a nonblank search/query of 1–100 printable ASCII characters before trimming. New name or explicit match requests negotiate
the server's `name-v1` capability and refuse unsupported servers without fallback.

Keyword terms of at least three characters after sanitization use FULLTEXT over
`name`, `display_name`, and `description`. Short original searches fall back to
`name`/`display_name`; longer searches whose sanitized terms are shorter than
three characters also fall back across `description`. Tags filter independently
by OR-any and are not keyword searched. Actual FULLTEXT rows may include numeric
`relevance`, retained in compact output. Since 0.21.0 `search_definitions` is compact by
default too; pass `format: "full"` for the full rows. A list request with `page` and no `limit` explicitly uses limit 50,
matching the API's default. `list_definitions` and `search_definitions` cap `limit` at 100; `list_versions` and `list_providers` at 200.

### What you cannot find

Search and list show what the API key can see: public definitions, plus the definitions of the
orgs the key acts for. An unbound key acts for every org of its user; a key bound to one org acts
for that org only, so its user's personal org and other orgs drop out. Another org's **private** or
**unlisted** definitions never appear, and a draft appears only to its org's publishers and to its
author while still a member. `get_definition` answers not found for a definition the key cannot
see, exactly as for one that does not exist: the registry does not say that something exists out
of sight. So "Claude can't find the agent I told it about" usually means the definition is private
or unlisted in an org this key does not act for. The owner can make it public, or connect with a
key that acts for that org (an unbound key, or one bound to it). An unlisted definition is readable
by its exact name with `get_definition`, unless another org published that name first: tool inputs
take bare names only, and a bare name means the org that published it first (see
[Which org a name means](#which-org-a-name-means)). The three tools' descriptions and the
not-found suggestion say this, so Claude can explain it in the conversation.

### Applicable unified diffs

Call `diff_versions` with `format: "unified"` and `diff_contract: "combined-v1"` (registry-mcp 0.9.0 or newer).
Add `full: true` to receive exact `sourceYaml`/`targetYaml` alongside `unified`.
An unchanged pair returns an empty patch. The SDK negotiates support and refuses
unsupported servers without falling back. Without `diff_contract`, `full: true` returns the
raw `fromYaml`/`toYaml` with no patch and takes precedence over `format`; that behaviour is
kept until a future major release, with at least 90 days' notice.

### Quality metric contracts

`compare_effectiveness` and `get_diff_impact` accept an optional `quality_contract: "nullable-v1"` (registry-mcp 0.8.3 or newer). Select it to preserve absent gate rates and deltas as null, with run-weighted basis, gate denominator and fraction units. Agent gate rates are null. Omitting it keeps the legacy numbers. It also needs a registry that advertises the capability: when it does not, the call returns `UNSUPPORTED_CONTRACT` instead of legacy numbers.

### Batch user lookup

`batch_users` defaults to the existing map (`format: 'map'` is also accepted).
With `format: 'envelope'`, UUID inputs are normalized to lowercase and deduplicated
in request order; both ID arrays use that order and canonical spelling. Unknown,
deleted, and null profiles appear in `missingIds`. The 100-input limit applies
before deduplication. The SDK requires consistent producer `found`/`notFound`
metadata and returns a response-validation error when it is absent or invalid.
In envelope format, `fields` selects public profile fields inside `data` while
retaining user keys and both `foundIds` and `missingIds`. For example,
`fields: ['id']` trims profiles to their IDs; `fields: ['data']` keeps complete
profiles. Public profile fields remain selectable for all-missing batches, and
unknown fields are rejected. Selecting only metadata leaves empty profile
objects under their user keys. Default map field selection retains its existing
behavior.

## Input limits

**Tool schemas mirror the API's field caps** ([`src/config/api-limits.ts`](https://github.com/Uluops/-uluops-registry-mcp/blob/main/src/config/api-limits.ts)), so an over-limit request is refused locally, by field name, instead of after a round trip:

- `yaml` at most 153,600 characters on create, update, validate, upgrade and update-and-publish, including YAML read from `file_path`;
- on `update_and_publish` only, `yaml` also at most 153,600 UTF-8 bytes. The registry API limits YAML in two units: every route counts characters, while validation and publishing also count UTF-8 bytes, so non-ASCII YAML reaches the byte limit first (a CJK YAML over 51,200 characters can be saved as a draft but not published). `update_and_publish` checks bytes before it writes anything, so it cannot leave a draft whose publish then fails. `validate_definition` passes the API's `valid: false` verdict (`PAYLOAD_TOO_LARGE`) through instead;
- `description` at most 1000 chars;
- `tags` at most 32, each at most 50 chars;
- deprecation `reason` at most 500 chars, `successor` as `name` or `name@x.y.z`;
- fork `new_name` at most 200 chars, lowercase letters, digits and hyphens;
- execution `source` at most 32 chars, `run_id` at most 64.

Here "character" means a UTF-16 code unit (JavaScript string length), as the API counts it.

## Rate limiting

This server uses [mcp-secure-server](https://github.com/aself101/mcp-secure-server), configured in [`src/config/server-options.ts`](https://github.com/Uluops/-uluops-registry-mcp/blob/main/src/config/server-options.ts) (global), [`src/config/limits.ts`](https://github.com/Uluops/-uluops-registry-mcp/blob/main/src/config/limits.ts) (message envelope) and [`src/config/tool-registry.ts`](https://github.com/Uluops/-uluops-registry-mcp/blob/main/src/config/tool-registry.ts) (per-tool caps and quotas). Per-tool security level and relaxed fields are in `tool-policies.json`, which ships with the package; `yaml` is not pattern-scanned at this layer, the registry API scans definitions at publish.

| Setting | Value | Notes |
|---------|-------|-------|
| Security level | `basic` | |
| Max requests/min | 120 | Global rate limit |
| Burst threshold | 15 | Requests within the burst window |
| Burst window | 5000 ms | |
| Automation detection | Disabled | The calling harness is trusted automation |

**A burst-limit rejection** arrives as a JSON-RPC error `-32602` with the generic message "Request could not be processed"; the cause is only in `error.data.reason`. Waiting about 5 seconds (the burst window) clears it.

Per-tool quotas apply as well. Read-heavy tools (list, get, search) allow up to 240 req/min. Write tools (create, update, publish) are 30-60 req/min.

Message size, string length, serialized-params size and the suspicious-message size all share one value, 1,114,112 bytes (1 MiB + 64 KiB), the registry API's own body limit on definition routes (1 MiB, `express.json({ limit: '1mb' })`) plus 64 KiB for the JSON-RPC wrapper, so any body the API accepts fits. A string's characters can never outnumber the message's bytes, so the message size is the one that binds and the others never fire first. Each tool's `maxArgsSize` in `tool-registry.ts` is the tool-scoped gate beneath it, never above it and exactly at it for the YAML tools; each tool's `maxEgressBytes` is kept at least 16 times its `maxArgsSize`, because mcp-secure-server checks egress at request time as argument bytes x 16.

## Development

```bash
git clone https://github.com/Uluops/-uluops-registry-mcp.git   # or git@github.com:Uluops/-uluops-registry-mcp.git
cd ./-uluops-registry-mcp                                       # the leading ./ matters: a bare leading - is read as an option
npm install
npm run build
npm test
npm run typecheck
npm run lint
```

## License

MIT
