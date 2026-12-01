/**
 * The refusal both `update_definition` and `update_and_publish` give when the requested version is
 * already published (Alex 2026-12-01, consumer-validate run #5 CGC-4). `version` means the version
 * the call produces, in both tools, so a published one cannot be produced again: the create the
 * fallback used to attempt would only conflict. The YAML's own version is overwritten with the
 * requested one, so bumping the version inside the YAML does not help either.
 */
export function publishedVersionRefusal(type: string, name: string, version: string): string {
  return (
    `Version '${version}' of ${type}/${name} is published and cannot be changed. ` +
    'To create a new version, pass its number as `version` (the YAML\'s version is overwritten with it). Nothing was written.'
  );
}
