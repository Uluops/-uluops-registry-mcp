/**
 * Shared wording for tool input fields and descriptions.
 *
 * `tools/list` is what a model reads to decide how to call a tool, so every input field carries a
 * `.describe()`. Fields that mean the same thing in many tools take their text from here so the
 * wording cannot drift between tools. Semantics and formats come only from the README, the SDK's
 * types and the registry API's schemas; this file invents no constraint.
 */

/** A required `version`. */
export const VERSION_REQUIRED = 'Semantic version of the target definition version, e.g. "1.1.0".';

/** `version` on update_definition and update_and_publish, which fall back to creating it. */
export const VERSION_TO_UPDATE =
  'Version to update, e.g. "1.1.0". If it does not exist or is published and yaml is provided, a new draft is created at this version instead.';

/**
 * What omitting `version` selects on the tools that take it optionally. Registry API
 * src/services/visibility/resolve.ts: an unversioned address resolves to the "head" — the
 * published version, else the newest deprecated or archived one, never a draft.
 */
export const HEAD_VERSION_NOTE =
  'Omitting version selects the published head: the published version or, when none is published, the newest deprecated or archived one (never a draft). The literal "latest" is accepted only by render_definition.';

/** An optional `version` that selects the head when omitted. */
export const VERSION_OPTIONAL =
  'Semantic version, e.g. "1.1.0". Omit to select the published head: the published version or, when none is published, the newest deprecated or archived one (never a draft). The literal "latest" is not accepted here.';

/** The `name` field everywhere a definition is addressed. */
export const NAME = 'Definition name, e.g. "code-validator".';

/**
 * Org resolution (README, ULUOPS_ORG_SLUG): the server sends the org header on writes only, so a
 * read and a write of the same bare name can mean different rows.
 */
export const ORG_NOTE =
  'A bare name on a read means the org that first published it; a write goes to the org in ULUOPS_ORG_SLUG. `namespace` in the output shows the owning org.';

/**
 * What a search, list or get cannot show (mcp-distribution spec §8.5). The registry's rule
 * (registry-api src/services/visibility/policy.ts, CAN_SEE / CAN_ENUMERATE): search and list show
 * public definitions plus those of orgs the caller belongs to; another org's private or unlisted
 * ones never appear, and drafts appear only to the owning org's publishers and the author. A read
 * of something the caller cannot see answers 404, the same as a definition that does not exist.
 */
export const VISIBILITY_NOTE =
  "Results hold only what you can see: public definitions, plus every definition of an org you belong to. Another org's private or unlisted definitions never appear, and a draft appears only to its org's publishers and its author. get_definition answers not found for a definition you cannot see, exactly as for one that does not exist. So if the user names a definition you cannot find, it may be private to an org you are not in: say so, and ask whether it is theirs and private (they can make it public, or add this account to the org) or unlisted (then get_definition with its exact name reads it).";

/** Fork variant of ORG_NOTE: the fork is a write. */
export const FORK_ORG_NOTE =
  'The source name on a read means the org that first published it; the fork itself goes into the org in ULUOPS_ORG_SLUG. `namespace` in the output shows the owning org.';

/**
 * Mutation responses replace `yaml` and `runtimeMd` with a preview (src/utils/trim-definition.ts).
 */
export const TRIM_NOTE =
  'In the response, yaml and runtimeMd are replaced by a short preview with their length; read the definition with get_definition (include_yaml, include_runtime) for the full text.';

/** `yaml` where one of yaml and file_path is required (create, validate, upgrade). */
export const YAML_FIELD =
  'Definition YAML (ADL, CDL, WDL or PDL), at most 153,600 characters. Provide exactly one of yaml and file_path.';

/** `yaml` where it is optional (update). */
export const YAML_FIELD_OPTIONAL =
  'New definition YAML (ADL, CDL, WDL or PDL), at most 153,600 characters. Provide at most one of yaml and file_path; with neither, only the other fields change.';

/** `yaml` on update_and_publish, which also holds the publish gate's byte limit. */
export const YAML_FIELD_PUBLISH =
  'New definition YAML (ADL, CDL, WDL or PDL), at most 153,600 characters and at most 153,600 UTF-8 bytes (the publish gate counts bytes). Provide at most one of yaml and file_path.';
