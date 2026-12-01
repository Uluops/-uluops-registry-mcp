/**
 * Patch the version field in definition YAML to match the requested version.
 * When update_and_publish or update_definition falls back to create (because the target version is
 * published or doesn't exist), the YAML on disk may still contain the old
 * version. The API extracts version from YAML metadata, so we must ensure
 * the YAML version matches the requested version before calling create.
 */
export function patchYamlVersion(yaml: string, newVersion: string): string {
  // Replace the first `version:` line value. Matches both root-level (e.g.
  // `version: 1.0.0` in an ADL document) and indented (e.g.
  // `  version: 1.0.0` nested under `interface:`) forms. `\s*` matches any
  // leading whitespace including none. Accepts unquoted or single/double
  // quoted version values, with optional prerelease (-rc.1, -beta.2) and
  // build metadata (+build.5) suffixes per semver 2.0.0.
  return yaml.replace(
    /^(\s*version:\s+)["']?\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?(?:\+[A-Za-z0-9.-]+)?["']?/m,
    `$1"${newVersion}"`
  );
}
