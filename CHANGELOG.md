# Changelog

## [Unreleased]

## [0.21.0] - 2026-12-14

**A minor release because `search_definitions` output changes shape with no input change:** rows are compact by default. A caller that reads `id`, counts or timestamps from search results, or passes `fields` naming one of them, must add `format: "full"`. Parent-spec prerequisites for remote distribution (mcp-distribution spec §8.3 and §8.5; mcp-uluops-ai checklist P0-7).

### Changed
- **`search_definitions` returns a compact projection by default.** It returned the full catalog record, about thirty fields per row, including internal identifiers (`id`, `authorId`, `orgId`, `tier`, `scanStatus`, `analyzerStale`), on every search: context spent on each call, and internal ids sent to a client we do not control. It now projects each row to the same fields as `list_definitions` (type, name, namespace, version, status, visibility, description, and `relevance` when present) and adds `format: "compact"` to the response. **Pass `format: "full"` for the old output.** The response changes shape with no input change, so a caller that read `id`, counts or timestamps from search results must add `format: "full"`. The `fields` meta-parameter still works, inside whichever projection `format` chose: `fields: ["executionCount"]` (or any field outside the compact set) on a search without `format: "full"` is now refused with the list of valid fields, where 0.20.0 returned it.

### Added
- **The discovery tools say what they cannot show.** `search_definitions`, `list_definitions` and `get_definition` descriptions now state the registry's rule: search and list show public definitions plus those of orgs the account belongs to; another org's private or unlisted ones never appear; drafts appear only to the org's publishers and the author; and a read of something out of sight answers not found, exactly as for a definition that does not exist. Without it, "Claude can't find the agent I told it about" was a dead end for the user. It says "the orgs the key acts for", not "your orgs": a key bound to one org sees that org only (registry-api `principal.ts`, C4), so the remedy for a user who is already a member is a key that acts for that org, not an invitation. It also says an unlisted definition is readable by exact name unless another org published the name first, since tool inputs take bare names only. `search_definitions`' description also gains the org note `list_definitions` and `get_definition` already carry (a bare name on a read means the org that first published it; `namespace` shows the owner). README gains a "What you cannot find" section, "Which org a name means" now says "the orgs your API key acts for" and links to it, and the not-found suggestion for a definition says a definition out of the key's sight answers not found too. The wording follows registry-api `src/services/visibility/policy.ts` (`CAN_SEE`, `CAN_ENUMERATE`), `principal.ts` and `resolve.ts`.

## [0.20.0] - 2026-12-13

### Changed
- **`@uluops/registry-sdk` 0.64.5 → 0.66.0 and `@uluops/sdk-core` 0.23.0 → 0.24.0** (exact pins, together, so the tree keeps one sdk-core).
  - **An argument refused before sending reads as such.** registry-sdk's own argument checks (name, version, type, limit, `include`, `diffContract`, ...) and sdk-core's path check (an id or name of `.` or `..`) now throw `ClientRefusedError`, a `ValidationError` subclass. The mapper used to give every `ValidationError` the API-rejection wording ("check the tool schema"). A branch ahead of it, matched by error **name**, now reports `error_type: "ClientRefusedError"`, `code: "CLIENT_REFUSED"`, `applied: false`, and a suggestion that nothing was sent and the named argument must be fixed. Not matched by `code`: sdk-core keeps a server's own code, so a response carrying `CLIENT_REFUSED` on a write that may have landed would have read `applied: false`.
  - **An id or name of `.` or `..`** used to reach a different endpoint one path segment up; it is now refused before sending.
- **`batch_publish` per-item failures carry the same signal**: an item refused before sending gets `error_type: "ClientRefusedError"` and `applied: false` in `failed[]`.
- **`ULUOPS_REGISTRY_TIMEOUT` above 2147483647 is refused at startup**, with a message naming the variable. Node's `setTimeout` runs such a delay as 1 ms, so every call timed out at once; sdk-core 0.24.0 refuses it too, but without naming the variable. (A value that does not parse as an integer still falls back to 30000, as before.)

## [0.19.0] - 2026-12-01

Fixes from consumer-validate run #5. A minor release because two inputs change behaviour: `retranslate_definition` loses `force`, and `update_definition`'s create fallback now honours the requested version. (0.18.4 was never published; its dependency bumps ride in this entry.)

### Added
- **`fork_definition` takes `display_name`.** The description already said "pass display_name to override" but the schema had no such field, so the call dropped it. It is passed to the registry as `displayName`; omitted, the fork's display name still derives from `new_name`.
- **Every tool input field has a description** (`tools/list` is what a model reads; 32 of 45 tool files had none). Wording is shared through `src/tools/field-descriptions.ts` and taken only from the README, the SDK types and the registry API's schemas. `README.md` gains a table of contents, an Upgrading note, a "Which org a name means" section, an "Input limits" section and a sample `list_definitions` response, and documents the `fields` meta-parameter every tool accepts.
- **`RESOURCE_TIMEOUT_MS` is documented** in the configuration table (default 15000).

### Changed
- **`update_definition`'s create fallback creates the REQUESTED version.** When the requested version does not exist or is published and `yaml` is provided, the tool used to create a draft at whatever version the YAML's own `version:` line carried and ignore `version`. It now patches that line to the requested version (the same `patchYamlVersion` as `update_and_publish`, moved to `src/utils/patch-yaml-version.ts`) and forwards `visibility` and `provenance`. The semantics change without a signature change: the result's version can differ from before. **A published requested version is now refused by name, in both `update_definition` and `update_and_publish`** ("Version 'X' of type/name is published and cannot be changed. To create a new version, pass its number as `version`…"), with nothing written. `version` means the version the call produces, in both tools (Alex 2026-12-01). Before, `update_definition` created a draft at the YAML's own version, so the habit of passing the published version with the YAML bumped to the next one worked; it no longer does. `update_and_publish` already wrote the requested version into the YAML, so for it this replaces a raw registry conflict with the named refusal. `tier`, `description`, `tags` and `change_type` are not accepted by the registry's create call; the response `_note` now names any of them that were sent and not applied, and `update_definition` on the new draft sets them.
- **Startup log lists what was registered.** The "connected and ready" line carried a hand-written list of 36 of the 44 tools (it omitted `archive_definition` and the eight analytics tools). It now logs `toolCount`, `tools` (a flat list) and `resources`, derived from the registrations. The old grouped keys (`session`, `p0_core`, `p1_extended`, `p2_admin`) are gone; anything that parsed them must read `tools`.
- **A short or malformed API key says what a key is.** The SDK's "Invalid API key format. Key too short (min 20 chars)" now ends with "UluOps API keys start with ulr_ and are created at https://app.uluops.ai/settings/api-keys (set ULUOPS_API_KEY)".
- **`RESOURCE_TIMEOUT_MS` is validated.** A value that is not a positive whole number falls back to 15000 with a warning on stderr. Before, `parseInt` read `15s` as 15 ms and `abc` as `NaN`, and `setTimeout` fired at once, so every resource read timed out. The name is kept: renaming would silently drop the setting for anyone who set it.
- **The missing-`type` guard is an explicit registration option** (`requiresType: true` in `createToolHandler`'s options) instead of a substring match on the `type` field's description. The 29 tools that refused a type-less call still do, and no other tool does (pinned in `src/__tests__/type-guard.test.ts`, measured on 0.18.4).
- **Tool descriptions say what the code does.**
  - An omitted `version` on `get_effectiveness`, `get_health`, `get_dependencies`, `get_dependents`, `get_execution_stats`, `list_forks`, `is_forkable` and `get_fork_lineage` selects the published head: the published version, else the newest deprecated or archived one, never a draft. The descriptions said "latest" or "latest published". The literal `latest` is accepted only by `render_definition`.
  - `update_definition`'s `tier` is the definition's endorsement tier (user, org, pro), not the subscription tier a 402 error names.
  - `archive_definition` no longer says "terminal ... resolvable by ID": it has no further lifecycle transition, is still resolvable by type, name and version, and can still be deleted.
  - `list_definitions`, `get_definition`, `update_definition`, `delete_definition` and `fork_definition` say that a bare name on a read means the org that first published it, a write goes to the `ULUOPS_ORG_SLUG` org, and `namespace` shows the owning org.
  - `set_default_type`, `list_definitions` and `search_definitions` say a session default is applied as the `type` filter when `type` is omitted, with no way to list all types until it is cleared. Behaviour is unchanged.
  - Mutation tools say `yaml` and `runtimeMd` come back as a short preview.
- **`@uluops/registry-sdk` 0.64.3 → 0.64.5 and `@uluops/sdk-core` 0.21.0 → 0.23.0** (exact pins, together, so the tree holds one sdk-core). The bump itself changes no tool, schema or behaviour. registry-mcp imports only `sanitizeString` from sdk-core, which did not change (re-verified 2026-12-01: `grep -rn "sdk-core" src --include='*.ts'` finds it only in `src/client/sdk-error-mapper.ts`). The sdk-core changes are to its artifact-description functions, and registry-sdk 0.64.4 and 0.64.5 only move its own sdk-core pin.
- `MUTATION-PASS.md` moves to `docs/` (it was never published).

### Removed
- **`retranslate_definition`'s `force` parameter**, its description sentence ("Use force=true to retranslate even if already current") and the mapping to `createNewVersion`. The registry's retranslate route takes no options and always updates in place, so `force` did nothing. This tool's schema is not strict: a caller that still passes `force` is not refused, the unknown key is stripped, and the call runs as before (an in-place retranslate). Nothing is sent as `createNewVersion`.
- The unused `SubscriptionTierSchema`. It was never exported from the package (the entry point exports only `main`).

### Fixed
- Three `explicit-function-return-type` lint warnings (`src/utils/tool-integer.ts` and two in a test).

### Security
- **`hono` override 4.13.14 → 4.13.23 and `@hono/node-server` 2.0.12 → 2.1.11.** Both sat inside moderate advisories (hono ≤ 4.13.15; node-server 1.19.10–2.1.5), inherited through `@modelcontextprotocol/sdk`, which this stdio server does not use to serve HTTP. `npm audit --omit=dev` still reports a moderate `minimatch` advisory nested under `mcp-secure-server`; that is its own dependency and the audit gate is `--audit-level=high`.
- **`cross-spawn` 7.0.6 → 7.1.2 in the lockfile** (GHSA-ghv9-86vm-4v8m, critical: command
  injection when spawning batch files on Windows). It reaches the production tree through
  `@modelcontextprotocol/sdk`, whose stdio client transport spawns processes. registry-mcp is a
  server and never uses that transport. `prepublishOnly`'s audit refused the release until the
  bump; the change is lockfile-only.

### Corrections to earlier entries
- 0.18.3 says a second `sdk-core` "would let an API error thrown inside registry-sdk fail every guard this server applies"; 0.18.2 says it "would not have broken error mapping". **0.18.2 is right for this server.** `sdk-error-mapper.ts` imports every guard (`isRegistryApiError`, `isNotFoundError`, ...) from `@uluops/registry-sdk/errors`, which re-exports them from registry-sdk's own sdk-core (`registry-sdk/dist/errors/errors.js:7-8`), so a guard and the error it tests always come from one copy, whatever sdk-core sits at the top of this tree. The only thing registry-mcp imports from sdk-core directly is `sanitizeString`, which has no class identity. One copy is still the right install (size, and any consumer that imports guards from sdk-core directly), which is why the pins move together. The released entries are left as written.

## [0.18.3] - 2026-11-27

### Changed
- **`@uluops/registry-sdk` 0.64.2 → 0.64.3 and `@uluops/sdk-core` 0.20.0 → 0.21.0** (exact pins, together). No tool, schema or behaviour change: sdk-core 0.21.0 only adds the `/artifacts` subpath, which this server does not import, and registry-sdk 0.64.3 only moves its own sdk-core pin. Both move so the tree keeps ONE sdk-core: its error guards (`isSdkApiError`) are `instanceof` checks, and a second copy would let an API error thrown inside registry-sdk fail every guard this server applies.

## [0.18.2] - 2026-11-08

**0.18.1 was never published to npm** (registry versions on 2026-11-08: 0.16.0, 0.17.0, 0.18.0). Its entry below was written and committed (`9fb6865`) but the publish did not happen, so this is the first release carrying 0.18.1's changes as well: registry-sdk 0.64.1's stored-id fix and hono 4.13.14. Upgrading from 0.18.0 takes both entries.

### Changed

- **`@uluops/sdk-core` 0.19.0 → 0.20.0 and `@uluops/registry-sdk` 0.64.1 → 0.64.2** (exact pins). No tool, schema or response changes. registry-mcp imports only `sanitizeString` from sdk-core, which 0.20.0 does not touch, and none of the 0.20.0 deltas (the `invalid` decision category, `retry({ maxRetries: 0 })`, the longer `Invalid baseUrl` message) is reached from `src/` (census 2026-11-08: `grep -rnE "\bretry\(|maxRetries|Invalid baseUrl|classifyDecision|DecisionCategory" src` → no hits).
- **Why:** registry-sdk 0.64.1 pinned sdk-core 0.19.0, so taking sdk-core 0.20.0 alone would nest a second copy. That would not have broken error mapping: `sdk-error-mapper.ts` imports its error classes and guards from `@uluops/registry-sdk/errors`, so they always match the copy registry-sdk throws from. Moving both together keeps one copy in the install (`npm ls @uluops/sdk-core`: `deduped`) and keeps the published dependency set on the cascade's versions.

## [0.18.1] - 2026-10-25 — not published (shipped in 0.18.2)

### Fixed

- **`@uluops/registry-sdk` 0.63.0 → 0.64.1 (exact).** 0.64.1 validates ids with `z.guid()`, not zod
  4's RFC-strict `.uuid()`, which refused ids the registry stores (two users and 1,313 of 2,767
  definition lineage ids failed it; production census 2026-10-25). A response carrying one could
  fail to parse inside a tool. One copy each of registry-sdk, sdk-core (0.19.0) and zod (4.6.7).
- **What MCP clients see: `tools/list` is byte-identical to 0.18.0** (all 44 tools, spawned over
  stdio and diffed). Tool **results** gain fields registry-sdk 0.64.0 added (ADL v1.20 P0d) and
  0.63.0 stripped: `validate_definition` passes through `warnings`, `schemaVersion`, `validatedAt`
  and `closure`; `render_definition` and definition reads pass through `closure`. Additive; a
  registry without them omits them.

### Security

- **`hono` override 4.13.7 → 4.13.14** (GHSA-5r4p-p66f-jhc7, moderate: `serveStatic` decodes the path
  twice). Inherited through `@modelcontextprotocol/sdk`; this server speaks stdio and never serves
  static files, so it was not reachable here. `npm audit --omit=dev`: 0.

## [0.18.0] - 2026-10-25

### Changed

- **mcp-secure-server 0.0.25-security → 0.1.1-security.**
  - **Compound emoji pass:** a compound emoji in a tool argument (a definition description, a YAML comment) no longer refuses the call. 0.0.25 refused any message containing the zero-width joiner U+200D (mcp-secure-server issue 53dd1c56).
  - **Security: every bidirectional control is refused:** U+202A–U+202E and U+2066–U+2069 (Trojan Source). Before, only U+202E was.
  - **Releases in between:** 0.0.26, 0.0.27 and 0.1.0 are mostly HTTP-transport changes, which this stdio server does not use. Four also apply to stdio:
    - notifications bypass Layer 4 method chaining;
    - Layer 5 sees a renamed tool's current name;
    - tool handlers receive every argument the SDK passes;
    - client responses are checked.

    The full suite passes on 0.1.1, validated through Verdaccio before the npm publish.
- **Tool schemas now refuse what the registry API refuses, by field name** (`src/config/api-limits.ts`; 2026-10-25 length audit).
  - **YAML 500,000 → 153,600 characters** on the five yaml-bearing tools. Through 0.17.0 a YAML between those sizes went to the API and came back as a 400. It is now refused here, with a message that names the unit; the API's own message says "150KB" for a character count.
  - **`update_and_publish` also refuses YAML over 153,600 UTF-8 bytes.** The registry API limits YAML in two units: every route counts characters, while validation and publishing also count UTF-8 bytes (`validateYamlSize`). Non-ASCII YAML reaches the byte limit first; a CJK YAML over 51,200 characters can be saved as a draft but not published. Through this release's first build, `update_and_publish` could write such a draft and then fail the publish. It now checks bytes before writing anything, and again after its create fallback rewrites the version line (which adds bytes). Draft tools keep the character limit only, as the API does. `validate_definition` passes the API's `valid: false` / `PAYLOAD_TOO_LARGE` verdict through. Found by consumer-validate run #4 (wittgenstein-analyst GI-3) and confirmed in the API source; the unit split itself is filed against the registry API (tracker 0639d482).
  - **`file_path`:** a file over the cap is refused when read; until now only a 5 MB guard applied.
  - **Other fields:** `description` ≤1000, `tags` ≤32 of ≤50, deprecation `reason` ≤500 and `successor` as `name[@x.y.z]`, fork `new_name` ≤200 and lowercase-hyphen, execution `source` ≤32 and `run_id` ≤64, provenance `contributed_at` an ISO 8601 datetime. All were uncapped here.
  - **What clients see:** these caps are advertised in `tools/list` (`maxLength`, `maxItems`, `pattern`).
- **The transport envelope 500 KiB → 1 MiB + 64 KiB** (1,114,112 bytes; `src/config/limits.ts`). It now derives from the registry API's body limit on definition routes (`express.json({ limit: '1mb' })`) plus headroom for the JSON-RPC wrapper, as `@uluops/ops-mcp`'s does from its API. Any body the API accepts therefore fits. The 500 KiB value rested on a 500,000-character YAML the API never accepted, and it refused a draft create the API does accept: a CJK YAML at the character limit with maximal provenance (50 contributors with CJK names) is about 540 KB. The five yaml tools' `maxArgsSize` follows the envelope.
- **`buildServerOptions` moved to `src/config/server-options.ts`,** so a test can build the exact production options. No behaviour change.

- **README:** documents `ULUOPS_REGISTRY_URL` and its two opt-in variables for non-default hosts (`ULUOPS_ALLOW_ANY_REGISTRY_HOST`, `ULUOPS_ALLOW_PRIVATE_REGISTRY`), which two consumer-validate agents found missing; states that a relative `file_path` resolves against the working directory; gives exact units for every size setting; and corrects the list-limit sentence (100 on `list_definitions`/`search_definitions`, 200 on `list_versions`/`list_providers`).

### Added

- **`api-limits.test.ts`:**
  - each cap at the API's value (accepted) and one past it (refused), on every tool that carries the field; 16 of these fail against 0.17.0;
  - the byte limit on `update_and_publish` at exactly 153,600 bytes, with draft tools still taking more;
  - a draft create at every API limit through the production pipeline, with a control that a message over the envelope is refused.

  Mutation-checked: removing the byte check, or restoring the 500 KiB envelope, fails its test.
- **`read-yaml-file.test.ts`:** a 153,601-char file is refused by name; one at 153,600 is read.
- **`tools.test.ts`:** `update_and_publish` refuses before creating when its version rewrite pushes the YAML past the byte limit (fails with the check removed).

## [0.17.0] - 2026-10-25

### Changed

- **zod 3.25.76 → 4.6.7; `@uluops/registry-sdk` 0.62.0 → 0.63.0 and `@uluops/sdk-core` 0.18.1 → 0.19.0 (all exact, sdk-core in the same change; zod-4 release train spec v0.2.1, T4).** Clears GHSA-mrhx-c7xc-m3w5 (zod < 4.6.6; no zod 3 fix). The installed tree holds one zod (4.6.7; was 3.25.76 here plus 4.3.6 under registry-sdk and 4.4.3 under `mcp-secure-server`, whose `^4.1.13` range now resolves 4.6.7) and one sdk-core. Validation messages and issue codes follow zod 4.
- **What MCP clients see (`tools/list`, Z7): 44 tools, each identical to 0.16.0 except one class.** Measured by spawning the 0.16.0 global install and this build over stdio and diffing every tool's `inputSchema`. **`additionalProperties: false` is no longer advertised on 49 object schemas.** zod 3's converter emitted it for strip-mode objects, which never refused an extra key: the server accepts and drops them, unchanged. zod 4 describes that behaviour accurately. `$schema` (draft-07) and every description are unchanged; the spec's predicted `required` change for `z.any()`/`z.unknown()` keys does not occur here (no such keys).
- **Integer parameters keep their 0.16.0 wire.** zod 4's `.int()` is advertised with `maximum: 9007199254740991`, which would have been new on 7 parameters (`page`, `offset`, `depth`, `dialectic_rounds`). `toolInteger()` (`src/utils/tool-integer.ts`) keeps `{ "type": "integer" }`, the same choice as `@uluops/core` 0.52.0: Anthropic accepts the bound, OpenAI (Codex) could not be probed. Pinned in `tool-registry-caps.test.ts` (fails with one site reverted to `.int()`).

### Fixed

- **Hand-built zod 4 `ZodError`s were reported as "Invalid input parameters".** zod 4's exported `ZodError` does not extend `Error` (`ZodRealError`, thrown by `.parse()`, does), so `mapZodErrorToMcp`'s `instanceof Error` guard dropped the per-field detail for one. It now also recognises zod's trait set, the same rule as both APIs' `utils/zod-errors.ts`.
- **zod 3 internals read at runtime, invisible to `tsc`.** `get_diff_impact` reached its refined schema's shape through a cast to `innerType()`, which zod 4 removed: tool registration threw, so no tool registered. zod 4 keeps a refined object a `ZodObject`, so the shape is read directly. `coerceNumericFields` unwrapped `ZodEffects`; it now unwraps zod 4's `ZodPipe` (`.transform()`) and keeps refined objects as they are.

### Security

- **Production audit: body-parser (high, DoS via trailing bytes after a compressed body) and fast-uri / ip-address (moderate) fixed** by `npm audit fix` without `--force`, lockfile only, all transitive through `@modelcontextprotocol/sdk`. Still open, moderate and below the publish gate: `hono` 4.13.7, held by the SDK's own range.

## [0.16.0] - 2026-10-16

### Changed

- **`@uluops/registry-sdk` 0.61.0 → 0.62.0 (exact).** `render_definition` results now carry the renderer fields registry-api returns: `factoryVersion`, `renderStack` (`{ factory, nunjucks, yaml }`), and for agents `resolvedProfile`, `scaffolding` and `declaredOutputShape`. SDK 0.61.0 stripped them silently. Live-checked over a real stdio session against production: the 0.15.0 server returns all five as `undefined`; this build returns them. Applies inline and with `output_path`.
- **`render_profile` describes `core` as declared-only** (definition-factory spec 25 D5; run #68 N21). The registry runs factory 0.81.0, so `core` renders only what the definition declares, with no factory-supplied output contract, scoring instruction or tone. The old description ("render without UluOps-specific sections") was the pre-0.81.0 meaning. Test: the description test fails against the old wording.

## [0.15.0] - 2026-10-08

### Changed

- **`@uluops/registry-sdk` 0.60.0 → 0.61.0** (exact, from npmjs). `get_model` and `list_models` now return
  `capabilities.reasoning` — the name the registry serves, which SDK ≤ 0.60.0 stripped — and
  `capabilities.extendedThinking`, now filled from it (it was always absent). **The field keeps its name and
  changes meaning:** a consumer reading `extendedThinking` sees `true` on reasoning models and `false` on
  others, where it saw nothing (thinking-capability-restore spec v0.7.1 §4.4). Verified with a live
  `get_model` call through the built server: `anthropic/claude-sonnet-4-5` → `reasoning: true`,
  `extendedThinking: true`; the 0.14.0 server returns neither. No tool or policy change.

## [0.12.0] – [0.14.0] - 2026-10-04 – 2026-10-08

*Published as 0.12.0 (2026-10-04), 0.13.0 (2026-10-06) and 0.14.0 (2026-10-08) without per-version headings;
the entries below were recorded under `[Unreleased]` and are grouped here as shipped. 0.14.0 contains every
entry (its tarball carries the P0m-3 caveat, checked 2026-10-08).*

### Added

- **Pooled-figure caveat on `get_execution_stats` and `get_ecosystem_overview`** (definition-version-dispositions spec v0.11.2 §4.1, amendment CM; P0m-3). Both now carry the new `UNVERSIONED_FIGURES_CAVEAT` in their description **and** as a `{"caveat": …}` content block on every success response. The sentence is pinned word for word here and in `@uluops/ops-mcp`. `UNVERSIONED_FIGURES_TOOLS` is pinned independently of the array. **Why:** AK (2026-10-02) had left figures with no version identity uncaveated; CM withdrew it. `get_execution_stats` takes a version but returns a count over every version and org whose body names none. **Consumers:** each success response gains a `{"caveat": …}` text block after the context block; `content[0]` is unchanged. **The sentence is keyed on provenance, not presence** (CL): it covers figures shown with a version too, since a version on the wire is not evidence it was checked, and it forbids recommending a definition's current version on these figures.
- `batch_users` accepts `format: 'envelope'` to expose validated found/missing user IDs, with canonical lowercase UUIDs deduplicated in request order. Default map output is preserved.

- Unsupported `name-v1` capability errors retain their code/tool context and explain that no keyword fallback was performed.
- Exact-name and literal-prefix discovery with `name`/`match` on `list_definitions` and `match` on `search_definitions`; existing keyword searches retain their behavior.
- Page, sort, and order on `search_definitions`, and optional FULLTEXT relevance in compact list rows.

### Changed

- `get_execution_stats` description no longer says "for a definition version": the version argument selects the route, and the counts are not limited to it (inventory row "Total runs, execution stats", tracker `7bf0d517`). Behaviour is unchanged.
- Pin `@uluops/registry-sdk` to 0.60.0 from public npm for the F19 response contract; replace the local Verdaccio SDK lock resolution for cold consumer installs.

### Fixed

- Envelope `batch_users` field selection projects public profiles while retaining user keys and both found/missing ID arrays; all-missing batches accept public profile fields.

- Resolve the SDK consumer lockfile against npmjs and refresh the existing sdk-core integrity for cold installs.

- List page requests without a limit now explicitly send limit 50, keeping offset calculation and server page size aligned.
- Numeric parameter coercion remains available for schemas with search combination refinements.

### Security
- `@modelcontextprotocol/sdk` `^1.30.0` → `1.32.1` (exact, as in `@uluops/ops-mcp`): clears GHSA-6qxp-vccf-f47h (high; 1.12.0–1.30.1, OAuth client could send credentials to a server-chosen authorization server), which failed the `npm audit --audit-level=high` step of `prepublishOnly`. Neither this package's `src/` nor `mcp-secure-server`'s `dist/` imports `@modelcontextprotocol/sdk/client` (searched 2026-10-08), so the OAuth client path is not reached; the bump clears the audit gate. Full suite and the lint/test/audit/build chain re-run on 1.32.1.
- Update the Hono override to 4.13.7 and resolve proxy-addr 2.0.8 to clear inherited production advisories before the F19 release.

## [0.11.4] - 2026-10-03

### Changed

- **Both caveats no longer say the pooled figures pool every version.** 0.11.3 said health, failure-domain and taxonomy figures "pool every version of the definition", and the pooled-versions caveat on `get_effectiveness` and `get_health` said "these figures pool every version". The issue-derived figures do not: registry-api `getEffectiveness` filters issues to the `definitionId` of whichever run carries one first (tracker `7ed97aa5`), so the false-positive, declined and resolution rates, the taxonomy, and the health factors built from them come from one version that need not be the one requested; and its runs carry no org filter (definition-version-dispositions A35 review, tracker run #67, amendment AS). The fix for `7ed97aa5` is not chosen, so the new wording uses "may" and "possibly" and stays true before and after it. Execution counts are now named among the figures that are not per-version (amendment AN). **What changes for you:** description and response-block text only.

### Fixed

- **The pooled-versions caveat is now pinned word for word**, like the cross-version one (it was asserted only by `toContain` against descriptions and responses, which a reworded constant passes).

## [0.11.3] - 2026-10-02

### Changed

- **Cross-version caveat reworded again: it no longer says every figure is per-version.** 0.11.2 said "each version ran in its own period, on its own artifacts" of every figure in `get_lineage`, `get_evolution`, `compare_effectiveness`, `get_diff_impact` and `get_translation_analytics`. Health, failure-domain and taxonomy figures are not per-version: the registry computes them over every version and persists them under whichever version was requested, so lineage, evolution and compare lay one pooled figure, stamped per version, side by side, and a difference there reflects when each version was last recomputed (definition-version-dispositions A33 review, tracker run #66; verified in registry-api `getEffectiveness` and `definition-analytics-service`). The new sentence says so, keeps the per-version clause for pass rates and scores, and drops "grades", which the dispositions spec reserves for another sense. **What changes for you:** description and response-block text only.

### Fixed

- **The test now pins the full sentence**, and `@uluops/ops-mcp`'s test pins the same literal, so a one-word drift in either package fails (A33 test-architect: "artifacts" → "artifact" survived 0.11.2's partial pin).

## [0.11.2] - 2026-10-02

### Changed

- **Cross-version caveat reworded: "from these figures alone" is gone.** It now ends "do not rank versions or recommend one on the basis of these figures, alone or combined with other figures", and adds that pass rates and scores are the agent's own grades, so an edit that changes leniency moves them without changing quality. **Why:** the 0.11.1 qualifier licensed a ranking as soon as a model added any second source — a dispositions record, a user's impression — which is the reading the caveat exists to stop (definition-version-dispositions A31 review, tracker run #65, two independent HIGH findings).
- **`get_effectiveness` and `get_health` now carry a pooled-versions caveat.** Both take a `version`, but the registry computes them over every version of the definition (`getEffectiveness` queries the tracker by name only; `getHealth` derives from it). **What changes for you:** a figure you read for `foo@1.2.0` was always the definition's figure across all its versions; the description and response now say so. Comparing these figures across versions compares one pooled number with itself.
- **`get_translation_analytics` no longer says it "shows translator impact on definition quality"**, which contradicted its own caveat.

### Added

- **The caveat now rides in the response, not only the description.** The seven tools above append a second content block, `{"caveat": "..."}`, to every success response. **Why:** a model reads the description when it picks a tool and the payload when it writes the answer, and these payloads carry `highestEffectiveness`, trends and retranslate recommendations. **What changes for you:** `content` has two text blocks on these tools; the data block is still `content[0]`.

### Fixed

- **The caveat test could pass with a tool silently removed.** It iterated `CROSS_VERSION_TOOLS`, the array it was checking, so deleting an entry passed (A31 test-architect, a demonstrated surviving mutation). The expected sets are now pinned in the test, and every other registered tool is asserted caveat-free. Controls run: removing a tool from either list, or the response note or description caveat from any tool, fails the suite.

## [0.11.1] - 2026-10-02

### Changed

- **Cross-version caveat on five tool descriptions:** `get_lineage`, `get_evolution`, `compare_effectiveness`, `get_diff_impact` and `get_translation_analytics` now end with: "Cross-version figures here are observational: each version ran in its own period, on its own artifacts, and its findings were triaged under the process of that time. Differences between versions are not evidence that an edit made the definition better or worse; do not rank versions or recommend one from these figures alone." **Why:** these tools return quality figures for several versions side by side, and `get_lineage` names a `highestEffectiveness` version and `get_evolution` a trend; a model asked "did my edit help?" reads them as the answer, and the data cannot support it (definition-version-dispositions spec v0.7.0, §4.1). **What changes for you:** description text only; inputs, outputs and ToolSpecs are unchanged. A test pins the caveat on each of the five tools; the same sentence ships in `@uluops/ops-mcp` on `get_agent_lifecycle`.

## [0.11.0] - 2026-10-01

### Changed

- **Reads are no longer scoped to `ULUOPS_ORG_SLUG`** (registry-sdk 0.56.2 → 0.57.0; definition
  visibility spec v0.5.1 I-3, phase 1b-iv). The SDK used to send `X-Org-Slug` on every request, and
  the registry treats a verified org header as a hard scope on reads — so with `ULUOPS_ORG_SLUG` set,
  `get_definition`, `list_definitions`, `list_versions`, `diff_versions` and the other read tools
  could not see any other org's public definitions (live, 2026-10-01: reading `system`'s public
  `safety-test-malicious` with `ULUOPS_ORG_SLUG=ulu-labs` → 404 on 0.10.x, 200 on 0.11.0). The
  header now goes on writes only, where it qualifies which org's row a name means. **What changes
  for you:** read tools return the marketplace view — your own org's private definitions still
  appear, by membership — and a bare name on a read means the org that first published it.
  `render_definition` was never header-scoped and is unchanged.
- **For a name another org published first, a read and a write of it now mean different rows.**
  Reads mean the org that published the name first; writes (`update_definition`,
  `update_and_publish`, `publish_definition`, …) mean `ULUOPS_ORG_SLUG`'s copy. A get → edit →
  update sequence on such a name would copy the other org's YAML onto yours without any error, so
  check `namespace` on what you read before writing it back. **Lost until qualified addressing (spec
  I-4, Phase 3):** reading your own org's copy of such a name — 0.10.x reached it because the header
  scoped every read. Nothing in prod is affected today (578 of 579 public definitions are
  `ulu-labs`, which published first).
- `list_definitions` compact output includes `namespace`, so rows of one name from different orgs
  are distinguishable.
- The SDK sends the header on definition writes only — not on validate, render preview, recording
  an execution or user lookups (it sent it on every non-GET in the first 0.57.0 candidate).

## [0.10.3] - 2026-10-01

### Fixed

- Map Registry SDK recovery details to MCP errors: lifecycle refusals include allowed transitions, blocked deletion gives a recovery action without exposing hidden references, invalid render targets list available targets, and malformed write responses warn that application state is unknown.
- Missing-key startup errors now identify the expected API key prefix and the key settings page.

### Changed

- Document guarded deletion of published, deprecated, and archived definitions, and put Node.js requirements and a package-local version check before the optional config-writing setup command.

## [0.10.2] - 2026-09-29

### Fixed

- File rendering retains inline metadata, including selected model, and warnings alongside path/byte receipts, with the full-profile default preserved.
- File output verifies physical containment against the configured root and uses an exclusive create when overwrite is omitted.

### Changed

- Document server-host output paths, `OUTPUT_BASE_DIR`/cwd resolution, symlink refusal and explicit overwrite in the tool schema and examples.

## [0.10.1] - 2026-09-28

### Changed

- `render_definition` defaults to `uluops-full` for both inline and file output. Pass `render_profile="core"` explicitly to omit UluOps-specific content. The planned core-default major release is canceled; the transition advisory is removed and the input description now matches the full default.

## [0.10.0] - 2026-09-27

### Changed

- `render_definition` keeps the current stored-profile behavior when `render_profile` is omitted and returns an advisory recommending explicit `core`. The next major release will default omission to `core`; existing full-profile callers should pass `render_profile="uluops-full"`.

## [0.9.0] - 2026-09-26

### Added

- `diff_versions.diff_contract="combined-v1"` selects applicable unified patches with exact source/target YAML when `full=true`. Updated SDK negotiates support; omitted selectors retain legacy full precedence.

## [0.8.3] - 2026-09-24

### Changed

- Add opt-in `nullable-v1` comparison/diff quality contracts with capability negotiation, nullable agent gate rates and explicit run-weighted fraction/denominator metadata. Omitted selection preserves the legacy contract.


## [0.8.2] - 2026-09-24

### Fixed

- **An unknown name in `fields` no longer reports a completed write as failed** (tracker
  `14baaacc`). The RG1 check (0.8.0) validates `fields` against the *response*, so it runs after
  the SDK call — for a write tool the mutation had already committed when the error came back.
  Observed 2026-09-24: `retranslate_definition` with `fields: [..., "promptHash"]` rewrote the
  stored `runtime_md` and returned "Unknown field(s) in 'fields'"; the retry then correctly said
  `changed: false`, which read as "nothing happened". A caller retrying a non-idempotent write
  (`create_definition`, `publish_definition`) on that error would apply it twice.
  - **Behaviour change, write tools only** (the 12 the security tool registry declares
    `sideEffects: 'write'`): an unknown field returns a success response — the known fields
    projected (the full result when none are known) in `content[0]`, and a `warning` naming the
    unknown fields and the valid set in `content[1]`. `content[0]` keeps its meaning, so clients
    that parse the first content item are unaffected.
  - **Read tools unchanged:** unknown fields are still rejected with the valid set listed —
    nothing happened, so rejecting is safe, and RG1's reason (silently dropped fields returned
    rows with no identity) still holds.
  - The test derives the write set from `toolRegistry` rather than listing names, so a new write
    tool is covered by construction; it failed for all 12 against 0.8.1.
- **The bundled `tool-policies.json` is loaded — it never was.** It shipped in `files`, but
  `src/index.ts` never passed `toolPoliciesPath`, and mcp-secure-server's default lookup
  (`TOOL_POLICIES_PATH` env → `<cwd>/tool-policies.json` → `~/.config/…`) cannot find it under an
  MCP host whose cwd is the user's project. None of its relaxations were ever in effect: inline
  YAML was pattern-scanned as content, and an 84 KB ADL was refused as "Path traversal detected"
  because its JSON-serialized form contains `\"...\"`, where `..\` matches the traversal
  pattern. Now passed explicitly (`require.resolve('../tool-policies.json')`, as @uluops/ops-mcp
  does). **Behaviour change:** the file's STORAGE-level `yaml` relaxation takes effect — YAML
  content is no longer pattern-scanned at the MCP layer (the registry API's publish-time
  definition safety scanner covers it); non-relaxed fields are still scanned (control: `../` in
  `create_definition.name` stays blocked). Four stale entries removed before loading
  (`create_definition.description`/`tags`, `upgrade_definition.source_format`,
  `record_execution.idempotency_key` — fields those tools do not accept); a new
  `tool-policy-fields.test.ts` binds the file to the input shapes.
- **Per-tool size caps re-derived** (`tool-registry.ts`). mcp-secure-server evaluates
  `maxEgressBytes` at REQUEST time as `argsBytes × 16`, so every tool whose egress was below
  16 × `maxArgsSize` had egress/16 as its real argument cap — observed: `set_default_type("workflow")`
  refused (18 B × 16 > 256) while `"agent"` passed; `validate_definition` capped near 6.4 KB;
  `create`/`update`/`update_and_publish` near 64 KB; `record_execution` and `delete_definition` at
  640 B. Every egress is now ≥ 16 × `maxArgsSize`; every tool allows ≥ 1 KB (the universal
  `fields` parameter); the five YAML tools' cap is exactly the shared 500 KB request envelope
  (new `config/limits.ts` `ENVELOPE_BYTES`, also feeding the four stacked envelope settings), so
  the tool gate neither binds first nor sits dead above it. `tool-registry-caps.test.ts` derives
  the rules from the Zod shapes; it failed 29 checks against 0.8.1's registry.

### Changed

- **mcp-secure-server `0.0.22-security` → `0.0.25-security` (exact pin).** Brings: `maxArgsSize`
  enforced on every tool and measured in UTF-8 bytes (0.0.23), non-object arguments refused
  (0.0.23), registration methods typed as the SDK's own (0.0.24), call-shaped patterns anchored
  against word suffixes (0.0.25). Registration now goes through `registerTool()` /
  `registerResource()` (the SDK marks `tool()` / `resource()` deprecated) via one adapter in
  `src/index.ts`; `McpToolResponse` and the resource types are `type` aliases and
  `ResourceContent` is the SDK's text-xor-blob union (types only, no runtime change).
- Verified over stdio against a dead registry URL, 0.8.1 vs this build:
  `set_default_type("workflow")` and an inline 84 KB `validate_definition` now pass the security
  layer (both refused on 0.8.1); `set_default_type` padded past 1 KB and `../` in a non-relaxed
  `name` are still refused.

## [0.8.1] - 2026-09-20

### Fixed

- Preserve structured upgrade refusals (`applicationState: not_applied`, reason and recovery guidance). Distinguish a malformed response after an upgrade (`applicationState: unknown`) and direct callers to read the definition and versions before retrying.

- **`get_evolution` no longer fails on a `volatile` trend.** `@uluops/registry-sdk` 0.52.0 →
  0.54.0 (0.53.0 was folded into it unpublished; `@uluops/sdk-core` 0.17.0 → 0.18.0 in the same
  change, as the SDK pins it — one `SdkApiError` identity in the process): the SDK's `trend`
  enum lacked `volatile` (analytics 0.11.0 classifies the trend
  from the slope confidence interval and emits it when the interval spans both dead-zone
  edges), so the tool answered with a ZodError for any such definition. registry-api
  currently maps the value to `stable` on the wire with a `trendNote`; once that mapping is
  removed (tracker `b1be69f3`) this tool reports `volatile` directly, and its description
  now lists all five values. `get_effectiveness` gains `effectiveness.declinedRate` (wontfix
  share) and `compositionLift.statistics.estimand` / `degreesOfFreedom`, and its
  `falsePositiveRate` / `resolutionRate` may be `null` when no issue is mature — they were
  `0` before only because the SDK refused null (tracker `a6adcb00`).

### Changed

- Pin `@uluops/registry-sdk` 0.54.0, `@uluops/sdk-core` 0.18.0, and `mcp-secure-server` 0.0.22-security. Preserve API-specific error codes and details through the SDK and improve nested protocol validation diagnostics.
- Require Node.js 20.3 or newer to match the SDK dependency; refresh runtime security overrides.

## [0.8.0] - 2026-08-24

### Changed — MCP tool-sweep non-breaking batch (RG10, RG11, RG15)

- **`version` is optional on six read tools** (RG10): get_dependencies,
  get_dependents, is_forkable, list_forks, get_execution_stats, and
  get_fork_lineage default to the latest published version when version is
  omitted — read-only graph questions about "the current one" no longer force
  an extra version lookup. archive_definition, delete_definition, and
  retranslate_definition deliberately keep version required (terminal or
  content-mutating actions on a moving "latest" target).
- **diff_versions documents its formats honestly** (RG11): the description
  now says the default sections format collapses to ["agent"] for ADL
  (prefer fields), and documents the fields format's valueDiff
  diff-match-patch opcodes ([0]=unchanged, [-1]=removed, [1]=added).
- **fork_definition documents the version reset** (RG15): forks start at
  1.0.0 by design, and the default display_name derives from the new name.

## [0.7.0] - 2026-08-23

### Added — MCP tool-sweep error-module batch (RG5, T3)

- **Structured error envelope, at parity with the tracker MCP** (RG5): every
  error response now carries `error_type`, `tool` (threaded through all 44
  tools), the API's cause `code` when present, and a `suggestion`. The
  registry's messages were already the better-written half of the product —
  the guidance lived in prose ("Deprecate it first."); now it is also
  structured, so an agent working across both servers can branch on one
  contract. 404 remedies are resource-keyed and name the discovery tool
  (definition → `list_definitions`/`search_definitions`, model →
  `list_models`, alias → `list_aliases`, …) — the tracker's T7 pattern.
- **Cause-keyed 403s**: `INSUFFICIENT_SCOPE` (read key attempting a write —
  names the write-scope fix) and code-based role denials
  (`INSUFFICIENT_ROLE`/`ROLE_REQUIRED`, with the "Requires <role> role"
  message-match retained as fallback). The 402 branch gains a suggestion
  naming it a tier limit, not a permissions problem.
- **Protocol-layer validation errors are readable** (T3, via
  `mcp-secure-server` 0.0.20-security): a tools/call with missing/mistyped
  arguments returns `Invalid arguments for tool get_model — provider:
  Required; model_id: Required. Fix the named field(s) and retry` instead of
  the MCP SDK's raw Zod dump. Proven end-to-end over stdio.
- Zod-layer errors (`mapZodErrorToMcp`) carry `error_type`, `tool`, and a
  suggestion. 401 guidance names the key-management page.

## [0.6.0] - 2026-08-23

MCP tool-sweep batch 3 (mechanical tail). Pairs with registry API ≥0.55.0 and
`@uluops/registry-sdk` 0.51.0.

### Changed

- **`list_providers` is paginated** (RG9): `limit` (default 50, max 200) and
  `offset` params; the response `total` is the whole catalog. The unpaginated
  default had outgrown a single MCP response (~197 providers / 55KB).
  **Observable change: a bare call now returns the first page, not everything.**
- **`get_diff_impact` accepts `from`/`to`** (RG14), matching its sibling
  `diff_versions`; `from_version`/`to_version` still work. Same concept,
  adjacent tools, no more coin-flip.
- **`get_effectiveness` description conditions the `provenance.independent`
  claim** (RG12): the independent/selfReported split exists only once
  qualifying executions do — at zero executions those fields are absent and
  there is no headline figure to quote. The description said otherwise.

## [0.5.0] - 2026-08-22

MCP tool-sweep batch 2 (tracker project `mcp-tool-surface-sweep`). Pairs with
registry API ≥0.54.0 (RG16's `changed` flag; RG2's repointed aliases).

### Fixed

- **The `fields` projection no longer destroys responses silently** (RG1):
  - Unknown field names are REJECTED with the valid set listed, instead of
    silently dropped (the failure that returned 30 rows with no identity).
  - Single-object payloads (`{definition: {...}}` wrappers, mutation envelopes)
    are projected INTO rather than erased — a fork with `fields` now returns the
    projected fork instead of bare `{}` with no proof of the write.
  - A sibling collection whose schema matches none of the requested fields is
    dropped rather than emptied to N×`{}` (aliases beside models); requesting a
    container by its own name keeps it unprojected. Empty arrays keep their
    container shape.
- **`set_default_type` actually works** (RG4): every definition tool declared
  `type` schema-required, so the protocol layer rejected type-less calls with
  -32602 BEFORE the session default could inject — the tool reported success and
  gated nothing. `type` is now optional-with-session-default on definition tools
  (list-tool `type` FILTERS stay genuinely optional and unguarded), with an
  actionable error when neither an explicit type nor a default is present.
  Custom-parse tools (render_definition, update_and_publish) resolve the default
  explicitly; batch_publish items keep explicit required types by design.
- **`get_execution_stats.window` means days again** (RG3): documented in days,
  implemented in minutes — `window: 7` silently returned seven MINUTES reported
  as a weekly figure. The day-denominated contract stands; the tool converts to
  the API's minutes at the boundary and says so.

### Changed

- **`@uluops/registry-sdk` 0.4x → 0.50.0, `@uluops/sdk-core` 0.15.0 → 0.17.0** —
  the SDK bump carries the batch's new response fields (retranslate `changed`,
  version `status`, lineage `chain`/`depth`/`root`) through to tool responses;
  the sdk-core bump rides in the SAME change because registry-sdk nests 0.17
  and a 0.15 direct pin would leave two SdkApiError class identities in one
  process (the dual-identity instanceof hazard the ops-sdk rule documents).
- **Alias-float contract documented where authors meet it** (RG2 docs):
  `resolve_alias`/`list_aliases` now state that a bare alias tracks the current
  family model and is repointed each generation (qualified ids pin), and that
  the absence of a `fable` alias is deliberate.
- **`retranslate_definition` description surfaces `changed: boolean`** (RG16) —
  distinguishing a correct no-op from work that silently didn't happen.

## [0.4.0] - 2026-08-21

### Changed

- **`list_definitions` defaults to a compact per-item projection** (`type`, `name`, `version`,
  `status`, `visibility`, `description`), with `format: 'full'` restoring the complete ~30-field
  catalog item (RE-PROBE-02 N4). The public catalog passed 550 definitions, at which point an
  unprojected default page (50 items, 2-space pretty-printed) exceeded MCP client response
  limits — the default call failed for exactly the callers the tool exists for. Same shape as
  the `get_language` compact default (R1). Compact responses carry `format: 'compact'` as a
  marker. Consumers reading fields outside the compact set from default responses must now pass
  `format: 'full'` — that is the observable break, and it is deliberate.
- **`fields` filtering no longer leaks unrequested scalar-array fields** (RE-PROBE-02 N3).
  `filterResponseFields` treated every array-valued key as a list container and kept it
  unconditionally, so `get_definition(fields: [...])` returned `tags` regardless of the request.
  Scalar arrays are now leaf fields subject to the same membership test as any other key; arrays
  of objects (and empty arrays) keep container semantics. A consumer that relied on receiving
  `tags` without requesting it must add `tags` to its `fields` list.
- **`record_execution` denials now explain themselves** (RE-PROBE-02 R16). The tool is
  admin-only by design (executions are recorded by the runtime; the endpoint's role gate is the
  API's) but was returning the platform's bare `"Requires admin role"`. The tool stays in the
  toolset — the MCP server never learns the caller's role, so it cannot be conditionally hidden —
  and the 403 now states that executions are recorded automatically and user keys never need the
  tool. Generic role-gate 403s across all tools additionally carry `required_role` and a
  `suggestion` explaining that role-gated operations belong to the runtime/operators. The role
  detection is message-matched (`Requires <role> role`) because the SDK's `ForbiddenError`
  currently drops the API's structured `INSUFFICIENT_ROLE` code; switch to code-based branching
  when sdk-core retains 403 code/details.

- **`@uluops/registry-sdk` 0.48.0 → 0.49.0** (registry-api ADR-013 activation prerequisite).
  Definition reads now tolerate the drop-aware deep-analysis fields: `deep.errorReason`
  validates as shape rather than a closed enum that threw on unknown reasons (the vocabulary
  is server-owned and grows — `unrepresentable_findings` shipped 2026-08-18), and
  `deep.droppedFindings` survives parsing instead of being strip-mode deleted. Latent until
  the registry's deep worker activates; this bump must be live before it does.

### Removed

- **`min_subscription` from `update_definition`.** The registry stopped accepting it on
  2026-08-05 (NEX-01) — the field is inert metadata, frozen at `free` since the 2026-06-10
  pricing pivot. The API strips it silently rather than rejecting, so the tool would have kept
  reporting success while changing nothing.

  The `@uluops/registry-sdk` pin (`0.47.1`) still declares the field on `UpdateDefinitionBody`;
  it is removed in SDK `0.48.0`. Bumping the pin is a separate step and is not required for this
  change to be correct — the tool simply no longer sends it.

## [0.3.7] - 2026-07-27

### Security

- Runtime dependency tree cleared of all audit findings:
  - `@modelcontextprotocol/sdk` `1.29.0` → `1.30.0`
  - `hono` override `4.12.25` → `4.12.32` (the pinned override had itself
    entered the advisory range GHSA-xgm2/GHSA-hvrm/GHSA-w62v; 4.12.27+ is fixed)
  - `@hono/node-server` override → `2.0.12` (entire 1.x line is in the
    GHSA-frvp-7c67-39w9 range; only used by the protocol SDK's HTTP transports —
    this server is stdio-only — and the full suite passes under 2.x)
  - transitive `fast-uri` + `mcp-secure-server`'s `brace-expansion` refreshed
    via `npm audit fix`
- Remaining audit findings are dev-tooling-only with no runtime path: the
  brace-expansion DoS advisory (GHSA-mh99-v99m-4gvg) fanned across the
  eslint/typescript-eslint tree (fix requires the eslint@10 major), and a
  low-severity Windows-only esbuild dev-server advisory range-pinned by
  tsx/vite. Accepted, revisit on the next lint-stack upgrade.

### Changed

- Bump `@uluops/registry-sdk` `0.46.0` → `0.47.1`: `list_models`, `get_model`,
  and `resolve_alias` now pass through the model pricing block —
  `cost: { input, output, cacheRead?, cacheWrite?, sourceUpdatedAt? }`, USD per
  **million** tokens (models.dev convention). `null`/absent = unpriced; the
  registry never fabricates `{input: 0, output: 0}` (honest-absent polarity), so
  a rate of `0` never means "unknown". `sourceUpdatedAt` is models.dev per-model
  entry provenance, not a cost capture date — treat rates without it as
  provenance-unknown. Requires registry API `2026-07-26`+ (older APIs simply
  omit the block). No handler or ToolSpec change: handlers return the SDK model
  verbatim, and the block is ~100 bytes per model — negligible against the
  500 KB (list) / 50 KB (get) egress caps.

## [0.3.6] - 2026-07-22

### Changed

- Bump `@uluops/registry-sdk` `0.45.0` → `0.46.0`: `list_versions` now passes
  through per-version author identity — `createdByName` (creator username,
  `null` for deleted users) and `provenance` (the version's contributor
  record). Select them via the generic `fields` meta-parameter, e.g.
  `fields: ["version", "createdBy", "createdByName", "provenance"]`. Requires
  registry API `2026-07-22`+ (older APIs simply omit the fields). No handler
  or ToolSpec change: `fields` filtering is generic (tool-handler), and
  provenance contributor records are a few hundred bytes per version —
  negligible against the 500 KB egress cap even at the 200-version limit.

## [0.3.5] - 2026-07-18

### Changed

- Bump `@uluops/registry-sdk` `0.44.0` → `0.45.0`: `list_definitions` /
  `search_definitions` now pass through `analyzerStale` (`boolean | null`) on
  list items — verdict currency computed server-side (`null` = never scanned,
  `true` = verdict predates the registry's current analyzer and is demoted in
  search ordering, `false` = current). Informational only: deliberately NOT
  part of `isListVerdictTrustworthy` — consuming agents should surface it as
  a disclosure ("verdict may be outdated"), never as an un-trust signal. No
  handler or ToolSpec change (verbatim passthrough; one boolean per item is
  negligible against the 1 MB egress ceiling).

## [0.3.4] - 2026-07-17

### Changed

- Bump `mcp-secure-server` `0.0.17-security` → `0.0.19-security`:
  - Layer 1 limit rejections carry cap provenance (`STRING_LIMIT_EXCEEDED`
    names the offending field path; each rejection names the cap that fired).
  - `command.shellAccess` patterns require invocation context instead of bare
    mentions — directly relevant here: security-agent definitions
    (security-analyst, mcp-validator) legitimately reference attack patterns
    in `knowledge_base` examples, and prose mentions of `powershell`/`cmd.exe`/
    `/bin/sh` (including shebangs) no longer reject at the transport layer.
  - Layer 2 serialized-params cap is configurable (`maxParamBytes`, was
    hardcoded 50000 bytes).
- **Server config: `maxParamBytes: 500KB` and `suspiciousMessageSize: 500KB`**
  (`src/index.ts`) — aligned to the existing `maxMessageSize`/`maxStringLength`
  ceilings. Definition tools (`validate`/`create`/`update`) carry full YAML in
  a single field that can exceed 50KB; without these, the raised 0.0.17 string
  cap was moot because Layer 2's 50KB param cap and Layer 3's 50KB
  suspicious-message hard block (basic preset) fired first — the same
  stacked-ceiling failure observed on the tracker MCP (positional-sweep
  run #19, 2026-07-17).

## [0.3.3] - 2026-07-12

### Changed

- Bump `@uluops/registry-sdk` to `0.44.0` — `list_definitions`/`search_definitions`
  now pass through the list-grain risk scalars (`riskLevel`/`scanStatus`/`deepStatus`)
  the registry API emits since the risk-verdict list projection (2026-07-12). No
  handler or ToolSpec change (verbatim passthrough; three scalars are well within
  egress limits). Consuming agents can rank/warn during discovery without a
  per-definition `get` — gate `riskLevel` on the SDK's `isListVerdictTrustworthy`
  (absent/null triple = pending, never clean; `none` + `scanStatus:'failed'` is a
  sentinel).

## [0.3.2] - 2026-07-07

### Changed

- Bump `@uluops/registry-sdk` to `0.41.0` — `effectiveness.passRate` is nullable (D11:
  agents report `null`, quality for agents is participation-based and score-only; a
  run-level gate result cannot be attributed to one constituent). `get_effectiveness`
  description explains the agent semantics so models render the null honestly.

## [0.3.1] - 2026-07-07

### Changed

- Bump `@uluops/registry-sdk` to `0.40.1` — `QualitySegment.actorCount` (the voting
  population a segment's numbers rest on) passes through the schemas; "based on N users"
  copy must use it, never `voterCount` (which is honestly 0 under a blend-mode score).

## [0.3.0] - 2026-07-07

### Changed

- Bump `@uluops/registry-sdk` to `0.40.0` — the SDK's zod schemas now pass the additive
  `provenance` block through (older SDKs' default `.strip()` silently dropped it), so
  `get_effectiveness` responses carry `metrics.provenance` with the independent vs
  selfReported quality split, and the per-version analytics tools carry the name-scoped
  provenance block.
- `get_effectiveness` / `get_health` tool descriptions now explain the voter-weighted
  quality semantics: one actor one vote, `provenance.independent` as the headline figure,
  the provisional-until-3-actors confidence label, and health's actor-diversity gate.


All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.18] - 2026-07-06

### Dependencies

- **sdk-core `0.14.0` → `0.15.0`, registry-sdk `0.38.0` → `0.39.0`** (the sdk-core
  0.15.0 coherent set). sdk-core 0.15.0 adds the streaming transport; this MCP does
  not consume it — pin-alignment only, collapsing the tree to a single
  `sdk-core@0.15.0`. No behavior change.

## [0.2.17] - 2026-07-02

### Dependencies

- **sdk-core `0.13.0` → `0.14.0`, registry-sdk `0.37.0` → `0.38.0`** (backfilled entry
  for the 0.14.0 cascade adoption; pin-alignment only).

## [0.2.16] - 2026-06-28

### Added

- **`uniqueExecutionCount` accepted as a `sortBy` value** on `list_definitions` (`SortFieldSchema` now `name | createdAt | updatedAt | executionCount | uniqueExecutionCount`). The registry exposes two execution counts — `executionCount` (total runs) and `uniqueExecutionCount` (distinct actors, gaming-resistant) — and the "popular" discovery rail ranks on the latter; this lets MCP callers sort by it.

### Changed

- **Bumped `@uluops/registry-sdk` `0.36.0` → `0.37.0`**, which adds `uniqueExecutionCount` to the definition shapes and to the SDK's `SORT_FIELDS`, so the new sort value passes the SDK's parameter handling.

## [0.2.15] - 2026-06-22

### Added

- **`renderProfile` parameter on `render_definition`** (`core` | `uluops-full`). Callers can now request the full UluOps render profile — failure taxonomy reference, failure-code guidance, tracker frontmatter, and JSON output block where the agent role supports them — instead of the `core` default. Threads through to `registryClient.render.get`, which forwards it as a query param to the registry. Verified end-to-end: an explorer rendered with `renderProfile: uluops-full` includes the `## Failure Taxonomy Reference` table; `core` omits it.

## [0.2.14] - 2026-06-17

### Fixed

- **Raised the per-string-parameter cap so realistic definition YAML passes through direct MCP fields.** `validate_definition` / `create_definition` / `update_definition` rejected full YAML in a single string field with `STRING_LIMIT_EXCEEDED` ("String parameter too long: N chars (max: 5000)") — the `mcp-secure-server` default per-string cap — even though the per-tool `maxArgsSize` already allowed 500 KB–1 MB. Bumped `mcp-secure-server` 0.0.16-security → 0.0.17-security (which exposes `maxStringLength` at server-create time) and set `maxStringLength: 500 * 1024` to align the per-string cap with the message ceiling. Proven: a 7842-char string parameter now passes structure validation where it previously failed. 354 tests green.

## [0.2.13] - 2026-06-17

### Added

- **`format` parameter on `get_language`** (`compact` default | `full`). `compact` returns a condensed schema digest — leaf fields collapse to one-line signature strings (`"req · string enum[a|b|c] · description"`), `$defs` stay flat with `→name` ref-pointers, `enum`s are complete, and `if`/`then`/`oneOf`/`allOf` conditional requirements (including `forbidden` fields) are preserved — sufficient to author a valid definition while ~50–75% smaller as emitted (ADL 87.6 KB → 41.8 KB). Dropped vs. full: patterns, length/range bounds, examples, `format`, `additionalProperties`. `format:'full'` returns the complete JSON Schema unchanged (default behavior preserved for that mode). Pure MCP-layer transform — no registry-api/SDK change. Live-verified end-to-end against a local registry (authored and validated a real ADL agent from the compact digest alone).

## [0.2.12] - 2026-06-16

### Changed

- **Bump `@uluops/registry-sdk` 0.33.0 → 0.35.0 and `@uluops/sdk-core` 0.11.1 → 0.13.0** (both exact). registry-sdk 0.34.0 added the real `ResponseValidationError` (response-schema failures now stay inside the `RegistryApiError` hierarchy) plus root exports for the safety/`riskProfile` types and `RetranslateResult`; 0.35.0 re-pinned `sdk-core` to 0.13.0. The direct `sdk-core` pin is moved in lockstep so the tree resolves a single `sdk-core` copy (consistent error-class `instanceof`). sdk-core 0.13.0 fixes pulled in: `retries: 0` makes one attempt and surfaces the real typed error; actionable 401 (server reason preserved + guidance); `isApiKey()` enforces minimum length. Pure passthrough — no tool-schema change. 348 tests green.

## [0.2.11] - 2026-06-16

### Changed

- **Bump `@uluops/registry-sdk` 0.32.0 → 0.33.0.** Surfaces the durable fork source-identity snapshot through the fork tools: `get_fork_lineage` (and the fork list/create paths) now return `sourceType` / `sourceName` / `sourceVersion` on the fork record plus `sourceAvailable` on lineage, so a fork's origin is readable even after the source is deleted (requires registry API ≥ V1 `2026-06-16`). Pure passthrough — no tool-schema change. Live-verified end-to-end against a local registry.

## [0.2.10] - 2026-06-11

### Security

- **Bump `mcp-secure-server` 0.0.15-security → 0.0.16-security.** Picks up the `executionWrappers` word-boundary fix: the `System Call` (`/system\s*\(/`) and `Exec Call` (`/exec\s*\(/`) content-layer patterns were unanchored, so benign prose like `filesystem (` matched the `system (` substring and was rejected as a CRITICAL command-injection attempt. The new `\b`-anchored patterns still catch real `system(`/`exec(` calls. Drop-in patch, no API change; build + dist unchanged.

## [0.2.9] - 2026-06-08

### Internal

- **Strengthen `prepublishOnly` script** to match the other public `@uluops/*` packages (ops-sdk, registry-sdk, ops-mcp 0.4.3, cli): `npm run lint && npm test && npm audit --audit-level=high --omit=dev && npm run build`. The prior `prepublishOnly` ran only `npm run build`, so `npm publish` skipped lint+test+audit and relied on the developer to remember to run them manually. Aligning the safety net with the rest of the public surface. No behavior change in the runtime package.

## [0.2.8] - 2026-06-08

### Dependencies

- **Bump `@uluops/registry-sdk` 0.30.2 → 0.31.1.** Wave-coordination bump for the live-tests T2 wave (R12 envelope rewrite + post-impl r2 hardening). Picks up:
  - **R12 envelope schemas** (0.31.0): `dependencies.get()` and `dependencies.getDependents()` now return real typed envelopes (`DependencyGraphResponse` with recursive `graph` + `flat` + `totalCount` + `maxDepth`; `DependentsResponse` with `Dependent[]` carrying `context`). Replaces the all-optional `dependencyGraphSchema` that silently parsed every real response as `{}`. The MCP layer passes SDK return types through opaquely, so no source changes here — but consumers of `get_dependents` / `get_dependencies` now receive the typed envelope shape via JSON-serialized tool responses.
  - **CWE-674 pre-parse depth guard** (0.31.1): `dependencies.get()` checks the envelope's `maxDepth` field before the recursive Zod parse runs, throwing `RangeError` when > `MAX_SAFE_GRAPH_DEPTH` (50, ~7× the live-verified production max of 7). A malicious or pathological 10k-deep payload would otherwise exhaust the V8 call stack via the recursive `z.lazy()` walk.
  - **CWE-20 defensive string ceilings** (0.31.1): `.max()` bounds on `name` (100), `version` (20), `context` (255) across `dependencyNodeSchema`, `flatDepSchema`, and `dependentSchema`. Oversized payloads convert from silent memory pressure into a loud `ZodError` at parse time.

Build + 348 tests pass on the new pin. No source changes in this package.

## [0.2.7] - 2026-06-07

### Fixed

- **Bumped `mcp-secure-server` 0.0.14-security → 0.0.15-security** (`package.json:67`) to pick up the `top`/`whoami` false-positive fix. The 0.0.14-security `command.systemInfo` regexes used `\b<cmd>\s*` — the `\s*` quantifier matches zero whitespace, so any identifier beginning with those letters tripped the COMMAND_INJECTION layer (`topPerformers`, `topology`, `topic`, `whoamiHandler`, etc.). Surfaced on 2026-06-07 when Codex called `get_ecosystem_overview({ fields: ["topPerformers"] })` and the request was rejected by layer 2 as `Top Process Monitor` before reaching the registry's subscription-tier check. Every other `fields` value reached the intended 403 — the field name was the sole trigger. The bidirectional `\b<cmd>\b` form in 0.0.15-security continues to block real shell invocations (`top`, `top -o cpu`, `top | head`, `top; ls`, `whoami`, `whoami | grep root`) but rejects identifier substrings cleanly. Verified via Verdaccio publish + install + live regex probe before npm promotion.

## [0.2.6] - 2026-06-07

### Fixed

- **Entry-point guard now resolves symlinks before comparing** (`src/index.ts:187-208`). The 0.2.5 guard compared `process.argv[1]` against `fileURLToPath(import.meta.url)` by literal string equality. That works under `node dist/index.js` but breaks silently under `npx -y @uluops/registry-mcp` — npx creates a `node_modules/.bin/<name>` symlink in a temp dir and execs that, so `argv[1]` is the symlink path while `import.meta.url` resolves to the symlink's target. The two strings never match, `isEntryPoint` returns false, `main()` never runs, and the process exits 0 with **no output on stdout or stderr** — not a "version mismatch" or a "couldn't find binary" — pure silence. Every Codex/Claude harness that pinned this package via `npx -y @uluops/registry-mcp@<v>` got a server that started, immediately exited, and produced no diagnostic the user could grep on. The new `resolvedEqualsModule()` helper calls `realpathSync` on both sides before comparing, normalizing the npx-symlink case while preserving the test-isolation property (vitest's runner is `argv[1]` during tests, not this file). Caught on 2026-06-07 after the 0.2.5 ship — the `definition-factory` fix made the package installable but didn't surface this second-layer bug because `node dist/index.js` (the diff probe used to verify 0.2.5) always matched argv[1] to the real path.

### Internal

- Added `realpathSync` import from `node:fs` to support the new guard. No new runtime dependencies — `realpathSync` ships with Node.

## [0.2.5] - 2026-06-07

### Fixed

- **Removed stale `@uluops/definition-factory` dependency** (`package.json:65`). The dep was listed at `0.36.0` but never imported by any source or compiled output — pure dead weight from an earlier prototype. Because `@uluops/definition-factory` is published as a **restricted** package on npm, every external `npx -y @uluops/registry-mcp` failed at install time with an unauthorized-package error before the binary ever started. `@uluops/ops-mcp` connected fine because it never had this dep; same `npx -y` launch shape, different resolution outcome. Surfaced on 2026-06-07 when WSL Codex couldn't connect to the registry MCP server while the tracker MCP server worked from the get. Local launches via `node dist/index.js` masked the bug because the dev's npm install can resolve org-restricted packages — only `npx -y` in an isolated tmp dir exhibits the failure. Build + dist + tests unchanged with the dep removed.

## [0.2.4] - 2026-06-07

Docs + packaging polish. Adds the standard 5-badge set to the README matching the rest of the public UluOps packages, and closes a packaging hygiene gap — the package declared `"license": "MIT"` but shipped without the LICENSE file. No behavioural change.

### Added

- LICENSE file (MIT, Copyright (c) 2026 UluOps) at the repo root. The package previously declared `"license": "MIT"` in `package.json` but the file was absent. Adding it makes the license terms reachable both from a GitHub-cloned consumer and from an unpacked npm tarball.
- LICENSE listed in the `files` array so it ships in the published tarball. Without this entry the LICENSE would have been added to the repo but excluded from the npm package — the same hygiene gap from a different angle.

### Changed

- README header gains the five shields.io badges (npm version, MIT license, node engine, TypeScript 5.7+, tests passing) immediately under the package name, matching the `@uluops/core` package presentation. The tagline was already present from the v0.2.3 ship; this completes the visual alignment with the rest of the public UluOps surface. Tests badge points to `src/__tests__/` (the actual test home in this repo).

## [0.2.3] - 2026-06-05

Polish release. Six tracker findings closed: documentation freshness,
filesystem availability + symlink hardening, src-tree naming alignment,
402 upgrade-URL prompt-injection guard, and 19 lint warnings removed
from the security-boundary module.

### Fixed

- **`readYamlFile` now wraps `realpathSync(WORKSPACE_DIR)` in a try/catch.** A typo'd `WORKSPACE_DIR` env var, an unmounted NFS path, or a fresh container where the dir hadn't been created yet previously threw an opaque `ENOENT` for the workspace root rather than the file the user actually asked about. The error message now names WORKSPACE_DIR explicitly and tells the user how to fix it.
- **`validateLogDir` now dereferences symlinks before the containment check (CWE-59).** A symlink at `LOG_DIR` could previously escape the cwd/`/tmp/` constraint because `resolve()` doesn't follow symlinks. Also dereferences the comparison anchors (cwd, `/tmp/`) so macOS's `/tmp` → `/private/tmp` symlink no longer breaks the legitimate `/tmp/...` case. Only active when `ENABLE_FILE_LOGGING=true`.
- **402 `upgradeUrl` now passes through a protocol/host guard before being embedded in MCP responses (CWE-601).** A compromised or malicious registry server could previously emit `javascript:`, `data:`, or off-domain URLs in the 402 response body, landing them in the consuming agent's context window as prompt-injection bait. The guard restricts the embedded URL to `https://` and host suffix `.uluops.ai` (or apex `uluops.ai`); anything else is dropped and the agent sees an upgrade message without a follow-able URL. Mirrors the SSRF defense in `config/index.ts`.

### Changed

- **`src/tools/check-forkable.ts` renamed to `src/tools/is-forkable.ts`.** The file registers `is_forkable` (renamed in v1.13.0 of the legacy package); the source filename was a legacy artifact. Internal-only rename — the tool name, schema, and behavior are unchanged.
- **19 `@typescript-eslint/strict-boolean-expressions` lint warnings cleared from `sdk-error-mapper.ts`.** The security-boundary module is now lint-clean. Every implicit truthiness check was converted to explicit `!== undefined` / `!== ''` / `=== true` form. No behavior change — but the file is now easier to reason about as code paths near credential redaction.
- **`isApiKey` detection in `src/index.ts` uses explicit `=== true`** for the optional-chained `startsWith('ulr_')`. Same intent as before; falls through to session-token auth when `apiKey` is undefined. Linter-friendly.
- **README test count updated to 348** (was stale at 329).



Hardening pass against the ship-pipeline findings. No new tools. No
breaking changes to existing tool contracts (the new `render_definition`
`overwrite` parameter defaults to `false` — agents that previously
silently overwrote files now receive a clear error response and need to
opt in).

### Fixed

- **`patchYamlVersion` now handles prerelease and build-metadata semver.**
  The regex `\d+\.\d+\.\d+` was extended to `\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?(?:\+[A-Za-z0-9.-]+)?`. Previously, source YAML with `version: 1.0.0-rc.1` would leave the `-rc.1` suffix stranded after the replacement, producing malformed YAML that the API would reject. Closes the AF-006 audit trigger that was acknowledged at v0.2.0 ship time.
- **`update_and_publish` create-fallback now guards `created.version`.** A malformed SDK response with a missing `version` field would have been silently passed through to `publish()`, producing a `/versions/undefined` URL and a 404 for a draft that was just successfully created. The handler now throws a descriptive error if `created.version` is missing or empty.
- **`render_definition` no longer silently overwrites existing files.** New `overwrite: boolean` parameter (default `false`). When false (the default) and `output_path` resolves to an existing file, the tool returns a clear MCP error rather than destroying the prior content. Agents that need replacement semantics must explicitly pass `overwrite: true`.
- **`batch_publish` per-item errors now carry rich SDK context.** Previously each failed-item entry only carried `error` (message) and `status`. The per-item catch now routes through a new `extractErrorContext(error)` helper that surfaces 402 `upgrade_url` + `required_tier` + `current_tier`, 429 `retry_after`, and 409 `nextAvailable` exactly as single-call tools do via `mapSdkErrorToMcp`.
- **MCP server now auto-runs on the proper ESM entry-point check** instead of `NODE_ENV !== 'test'`. A stray `NODE_ENV=test` in the user's shell, CI, or `direnv` no longer silently disables `main()` — the harness would have started and hung waiting for stdio JSON-RPC that never arrived. Tests already import `main` directly and call it; no test changes needed.

### Changed

- **`isNumericSchema` swapped Zod `_def.innerType` access for Zod's public `unwrap()` / `removeDefault()` API.** Avoids coupling to Zod private internals that can rename across minor versions and would silently disable numeric coercion at the MCP boundary if Zod's `_def` shape ever changes.
- **`isPublishedStatusError` extracted to a shared `src/utils/error-guards.ts` module.** Previously this 3-line guard was duplicated verbatim across `update-definition.ts` and `update-and-publish.ts`. A future change to the underlying API error message now updates one location instead of two.
- **Added `prepublishOnly: npm run build` script.** Future `npm publish` runs no longer rely on the maintainer remembering to build first.

### Added

- **`extractErrorContext(error)` helper in `client/sdk-error-mapper.ts`** — returns the same structured fields (`status`, `required_tier`, `upgrade_url`, `retry_after`, `nextAvailable`) that `mapSdkErrorToMcp` produces, but without wrapping them in an MCP envelope. Used by `batch_publish`.

### Tests

348 tests pass (was 345, +3 regression coverage):
- New: `patches prerelease semver versions in yaml during create fallback`
- New: `refuses to overwrite an existing file when overwrite is not opted into`
- New: `writes to existing file when overwrite: true is passed`

## [0.2.1] - 2026-06-05

### Changed

- **Backend URL resolution deferred to the SDK.** Previously the MCP server
  shadowed `@uluops/registry-sdk`'s `DEFAULT_BASE_URL` with its own copy
  and effectively required `ULUOPS_REGISTRY_URL` (treating empty/undefined
  as "use the shadow constant"). The SDK already resolves the correct
  production URL (`https://api.uluops.ai/api/v1/registry`) by default and
  switches to localhost when `NODE_ENV=development`; the MCP now passes
  `baseUrl` through as `undefined` when the env var is unset/empty and lets
  the SDK own URL resolution. Public consumers no longer set anything but
  `ULUOPS_API_KEY`. README's configuration table reduced to consumer-
  relevant variables; `ULUOPS_REGISTRY_URL` removed from the public
  surface (still honored by the code when explicitly set).
- **SSRF defense and host allowlist now gate on `baseUrl !== undefined`.**
  When the operator does not set `ULUOPS_REGISTRY_URL` the SDK uses a
  trusted compile-time constant, so the URL-parse/allowlist/private-host
  checks are skipped — they only run when an operator explicitly provides
  a URL that needs validation. Identical behavior for any URL that was
  previously accepted; previously-rejected URLs are still rejected.
- **Pairs with `@uluops/setup@0.6.4`** which stopped stamping
  `ULUOPS_REGISTRY_URL` into `.mcp.json` files during onboarding, and with
  `@uluops/ops-mcp@0.2.1` which applied the same fix to the ops tracker.

### Internal

- `DEFAULT_BASE_URL` constant removed from `src/config/index.ts`.
- `ApiClientConfig.baseUrl` type widened to `string | undefined`.
- Startup log apiUrl line shows `(SDK default)` when baseUrl is unset.

## [0.2.0] - 2026-06-05

First release of the monorepo `@uluops/registry-mcp` package at parity
with the standalone `uluops-registry-mcp` 0.1.1 codebase, prepared for
first public npm publish under the scoped name.

### Added

- **`list_languages` and `get_language` tools** — language registry
  read tools surfaced through the MCP server.

### Changed

- **`@uluops/registry-sdk` bumped `^0.27.2` → `0.30.2`** (three minor
  versions). Pulls in 0.29.0 publish-warning surfacing, 0.30.x sdk-core
  security hardening cascade, and the schema-removal cleanup.
- **`@uluops/sdk-core` confirmed at `0.11.1`** with `redirect: 'error'`
  on all fetch sites, control-character stripping, and widened sensitive-
  key coverage (`x-api-key`, `set-cookie`, `proxy-authorization`).
- **All runtime and dev dependencies pinned to exact versions** per the
  2026-06-01 UluOps supply-chain hardening policy.
- **`vitest` and `@vitest/coverage-v8` bumped to `4.1.8`** — eliminates
  the moderate-severity esbuild advisory chained through vite. `npm audit`
  now reports 0 vulnerabilities.

### Not included

- **`sync_models` admin tool deliberately excluded.** Calls a private
  registry admin endpoint not exposed through the public SDK; reserved
  for internal use and intentionally never shipped in this public package.

### Historical lineage (legacy `uluops-registry-mcp` versions below)

## [1.14.0] - 2026-05-20

### Changed
- Custom credential redaction replaced with `sdk-core` `sanitizeString`

## [1.13.0] - 2026-05-18

### Changed
- `check_forkable` MCP tool renamed to `is_forkable`
- SDK method calls updated for `registry-sdk` v0.21.0 renames

## [1.12.0] - 2026-05-15

### Changed
- `forks.getLineage` renamed to `forks.getAncestry` after SDK rename

## [1.11.0] - 2026-05-07

### Added
- `nextAvailable` version surfaced in 409 conflict MCP response

### Fixed
- Definition write tool limits bumped to 1MB for large agent YAML files

## [1.10.0] - 2026-04-30

### Added
- `target` and `model` params on `render_definition` MCP tool

## [1.9.0] - 2026-04-28

### Added
- 402 `SubscriptionRequired` error handling with `source=mcp` tracking

## [1.8.0] - 2026-04-27

### Added
- `provenance` input on `create_definition` and `update_definition` tools
- `authorshipType` filter on `list_definitions` and `search_definitions` tools

## [1.7.0] - 2026-04-15

### Fixed
- `get_diff_impact` handler parameter access corrected

## [1.6.0] - 2026-04-12

### Added
- Pagination on `list_versions` tool
- `format` param on `diff_versions` tool (field-level, unified, summary)
- Session token authentication as alternative to API keys

## [1.5.0] - 2026-04-09

### Fixed
- `file_path` resolved before Zod parse in `update_and_publish`

## [1.4.0] - 2026-04-07

### Added
- `archive_definition` MCP tool
- `archived` status added to `DefinitionStatusSchema`
- `is_fork` filter on `list_definitions` and `search_definitions`
- 8 analytics tools: `get_effectiveness`, `compare_effectiveness`, `get_execution_stats`, `get_evolution`, `get_health`, `get_ecosystem_overview`, `get_translation_analytics`, `get_translator_version`

### Fixed
- `archive_definition` tool spec added to security registry
- `isFork` uses camelCase after `normalizeKeys` transformation

## [1.3.0] - 2026-03-29

### Added
- Org slug support via `ULUOPS_ORG_SLUG` env var

### Fixed
- Error handling overhauled for actionable agent-facing messages

## [1.2.0] - 2026-03-01

### Added
- Composite workflow tools: `update_and_publish`, `batch_publish`
- Summary mode as default for version diff
- `cognitive-lens` and `explorer` added to domain enum
- Production URL default so users only need API key

### Fixed
- String-typed numeric params coerced before Zod validation
- Symlink traversal prevented in file reads and writes (CWE-59)

## [1.1.0] - 2026-02-21

### Added
- `file_path` parameter on `create_definition`, `validate_definition`, `update_definition`, and `upgrade_definition` — read YAML from disk
- `output_path` on `render_definition` for direct file writing
- Session defaults, richer search, and response field selection
- Smart version-up on published or missing versions in `update_definition`
- Mutation tool responses trimmed of `yaml`/`runtimeMd` for conciseness
- `fields` meta-parameter exposed in MCP tool schemas

### Security
- Directory containment on `output_path` in `render_definition` (CWE-22)
- Directory containment on `file_path` in YAML tools (CWE-22)

### Fixed
- Redundant type assertions removed in `trimDefinitionResponse`
- Template expression safety for `fsError.code` in `readYamlFile`
- Double assertion pattern replaced with runtime type guard
- Dynamic imports replaced with static imports in `render_definition` catch block
- 70+ ship pipeline validation issues resolved across security, docs, type safety, and tests

## [1.0.0] - 2026-02-16

### Added
- Initial release of UluOps Registry MCP client
- 31 tools across 8 domains: definitions, models, versions, dependencies, forks, executions, translation, users
- 4 resources via `registry://` URI scheme
- `createToolHandler` factory with Zod validation, snake_case→camelCase normalization, and SDK error mapping
- Security hardening via `mcp-secure-server` with per-tool rate limits and payload size controls
- Error sanitization stripping sensitive data (API keys, tokens, stack traces) from MCP responses
- Test suite with 194 tests covering all tools, resources, and registry config

[Unreleased]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.9.0...HEAD
[0.9.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.8.3...v0.9.0
[0.8.3]: https://github.com/Uluops/-uluops-registry-mcp/releases/tag/v0.8.3
[0.2.18]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.15...v0.2.18
[0.2.15]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.13...v0.2.15
[0.2.13]: https://github.com/Uluops/-uluops-registry-mcp/releases/tag/v0.2.13
[0.2.9]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.8...v0.2.9
[0.2.8]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.7...v0.2.8
[0.2.7]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/Uluops/-uluops-registry-mcp/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Uluops/-uluops-registry-mcp/releases/tag/v0.2.0
[1.14.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.13.0...v1.14.0
[1.13.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Uluops/-uluops-registry-mcp/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Uluops/-uluops-registry-mcp/releases/tag/v1.0.0
