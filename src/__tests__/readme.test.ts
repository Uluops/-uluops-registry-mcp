import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { RegistryClient } from '@uluops/registry-sdk';
import { registerAllTools } from '../tools/index.js';
import { registerAllResources } from '../resources/index.js';

const readme = readFileSync(fileURLToPath(new URL('../../README.md', import.meta.url)), 'utf8');

function registered(): { tools: string[]; resources: number } {
  const tools: string[] = [];
  let resources = 0;
  const server = {
    tool: (name: string): void => { tools.push(name); },
    resource: (): void => { resources += 1; },
  };
  registerAllTools(server as never, {} as RegistryClient);
  registerAllResources(server as never, {} as RegistryClient);
  return { tools, resources };
}

describe('README claims that the code can contradict', () => {
  const { tools, resources } = registered();

  it('states the number of registered tools and resources', () => {
    const stated = /Provides \*\*(\d+) tools\*\* and \*\*(\d+) resources\*\*/.exec(readme);
    expect(stated).not.toBeNull();
    expect(Number(stated?.[1])).toBe(tools.length);
    expect(Number(stated?.[2])).toBe(resources);
  });

  it('lists every registered tool in a table row', () => {
    const missing = tools.filter((t) => !readme.includes(`| \`${t}\` |`));
    expect(missing).toEqual([]);
  });

  it('does not describe a parameter the tool no longer has', () => {
    expect(readme).not.toMatch(/force=true|`force`/);
  });

  it('has no internal ticket or priority labels in headings', () => {
    const headings = readme.split('\n').filter((l) => l.startsWith('#'));
    expect(headings.filter((h) => /\((P[0-3]|F\d\d)\)/.test(h))).toEqual([]);
  });

  it('has no static test badge', () => {
    expect(readme).not.toMatch(/img\.shields\.io\/badge\/tests-/);
  });

  it('keeps every Contents link pointing at a real heading', () => {
    const slug = (h: string): string => h.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');
    const anchors = new Set(readme.split('\n').filter((l) => /^#{1,6} /.test(l)).map((l) => slug(l.replace(/^#+ /, ''))));
    const links = [...readme.matchAll(/\]\(#([a-z0-9-]+)\)/g)].map((m) => m[1] as string);
    expect(links.length).toBeGreaterThan(20);
    expect(links.filter((l) => !anchors.has(l))).toEqual([]);
  });
});
