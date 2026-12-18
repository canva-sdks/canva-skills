// The ChatGPT upload zip keeps the layout of the 17.0.3 upload, which OpenAI's
// portal accepted on 20 Nov 2026: only its own files at the root, the same
// manifest fields in the same order, and the same MCP config. The manifest's
// wording is pinned to the 17.0.7 file, which advertises the editor beside the
// chat. Each failure message starts with what differs, since CI shows it as a
// PR annotation.
//
//   node --test test/chatgpt-zip.test.ts

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// From the 17.0.3 zip.
const ROOT_FILES = ['LICENSE', 'mcp.json', 'plugin.json', 'assets/logo.png'];
const MANIFEST_KEYS = [
  '$schema', 'name', 'description', 'repository', 'keywords', 'version', 'author', 'author.name', 'homepage', 'license',
  'extensions', 'extensions.com.openai', 'extensions.com.openai.interface',
  ...['displayName', 'shortDescription', 'longDescription', 'developerName', 'category', 'capabilities', 'websiteURL',
    'supportURL', 'privacyPolicyURL', 'termsOfServiceURL', 'defaultPrompt', 'logo', 'composerIcon']
    .map(k => `extensions.com.openai.interface.${k}`),
  'extensions.com.openai.review', 'extensions.com.openai.review.prompts',
  'extensions.com.openai.publication', 'extensions.com.openai.publication.release_notes',
];
// Manifest values named one by one, so a failure says which field changed: 17.0.3's,
// except review.prompts, which 17.0.7 extends with a prompt that uses the editor.
const SAME = {
  $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
  name: 'canva',
  repository: 'https://github.com/canva-sdks/canva-skills',
  author: { name: 'Canva Pty Ltd.' },
  homepage: 'https://www.canva.com',
  license: 'Apache-2.0',
  extensions: {
    'com.openai': {
      interface: {
        displayName: 'Canva',
        shortDescription: 'Create, review, edit designs',
        developerName: 'Canva Pty Ltd.',
        category: 'Creativity',
        capabilities: [],
        websiteURL: 'https://www.canva.com',
        supportURL: 'https://www.canva.com/help/contact-us/',
        privacyPolicyURL: 'https://www.canva.com/policies/privacy-policy/',
        termsOfServiceURL: 'https://www.canva.com/policies/terms-of-use/',
        logo: './assets/logo.png',
        composerIcon: './assets/logo.png',
      },
      review: {
        prompts: [
          'Create an editable Instagram post announcing our Saturday farmers market.',
          'Turn this Instagram announcement into a story and a three-slide carousel.',
          'Create a poster for our bake sale, then open it beside the chat and make the selected headline bigger.',
        ],
      },
    },
  },
};
// skills/canva-instagram-post/SKILL.md in the 17.0.3 zip, the folder's only file.
const INSTAGRAM_SHA256 = '95e0345286e9b4d9d924105a72c50322f7b8b767ca87ead2e6883e5e0f902e62';
// plugin.json in the 17.0.7 upload. A later upload needs a higher version, so only that may differ.
const MANIFEST_VERSION = '17.0.7';
const MANIFEST_SHA256 = '2baa3b3ef6d917666cdb55c48cdb50674395db1aa0f39f0e29e89bd95b215b20';
const MCP = {
  $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
  mcpServers: { canva: { type: 'streamable-http', url: 'https://openai.canva.com/mcp' } },
};

const dir = mkdtempSync(join(tmpdir(), 'chatgpt-zip-'));
const zip = join(dir, 'upload.zip');
execFileSync(join(root, 'scripts/chatgpt-zip.sh'), ['plugins/canva-codex', 'LICENSE', zip], { cwd: root });
const entries = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n');
const read = (f: string) => execFileSync('unzip', ['-p', zip, f], { encoding: 'utf8' });
const manifest = JSON.parse(read('plugin.json'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const keyPaths = (o: Obj, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => {
  const path = at ? `${at}.${k}` : k;
  return [path, ...(isObj(v) ? keyPaths(v, path) : [])];
});
const at = (o: unknown, path: string[]) => path.reduce<unknown>((v, k) => (isObj(v) ? v[k] : undefined), o);
// One line per value that differs from `want`, such as: mcpServers.canva.url is "x", 17.0.3 has "y".
const differences = (got: unknown, want: Obj, baseline: string, path: string[] = []): string[] => Object.entries(want).flatMap(([k, v]) => {
  if (isObj(v)) return differences(got, v, baseline, [...path, k]);
  const now = at(got, [...path, k]);
  return JSON.stringify(now) === JSON.stringify(v) ? [] : [`${[...path, k].join('.')} is ${JSON.stringify(now)}, ${baseline} has ${JSON.stringify(v)}`];
});
const noDifferences = (file: string, lines: string[]) => assert.ok(!lines.length, `${file}: ${lines.join('; ')}`);

test('zip root is LICENSE, mcp.json, plugin.json, assets/logo.png, as in 17.0.3', () => {
  const first = entries.slice(0, ROOT_FILES.length);
  assert.ok(first.join() === ROOT_FILES.join(), `the zip starts ${first.join(', ')}; 17.0.3 starts ${ROOT_FILES.join(', ')}`);
});

test('zip holds nothing else but skills/<name>/SKILL.md and references', () => {
  const stray = entries.slice(ROOT_FILES.length).filter(e => !/^skills\/[a-z0-9-]+\/(SKILL\.md|references\/[^/]+\.md)$/.test(e));
  assert.ok(!stray.length, `files 17.0.3 had no place for: ${stray.join(', ')}`);
});

test("zip has exactly Codex's skills, each named for its folder", () => {
  const zipped = [...new Set(entries.filter(e => e.startsWith('skills/')).map(e => e.split('/')[1]))].sort();
  const codex = readdirSync(join(root, 'plugins/canva-codex/skills')).sort();
  assert.ok(zipped.join() === codex.join(), `the zip has ${zipped.join(', ')}; plugins/canva-codex/skills has ${codex.join(', ')}`);
  const misnamed = zipped.filter(name => !new RegExp(`^---\\n[\\s\\S]*?^name:\\s*${name}\\s*$`, 'm').test(read(`skills/${name}/SKILL.md`)));
  assert.ok(!misnamed.length, `SKILL.md name doesn't match its folder: ${misnamed.join(', ')}`);
});

test('canva-instagram-post is the only skill, as in 17.0.3', () => {
  const others = [...new Set(entries.filter(e => e.startsWith('skills/')).map(e => e.split('/')[1]))].filter(name => name !== 'canva-instagram-post');
  assert.ok(!others.length, `the zip has skills 17.0.3 didn't: ${others.join(', ')}`);
});

test('canva-instagram-post is SKILL.md alone, byte for byte as in 17.0.3', () => {
  const others = entries.filter(e => e.startsWith('skills/canva-instagram-post/') && e !== 'skills/canva-instagram-post/SKILL.md');
  assert.ok(!others.length, `skills/canva-instagram-post holds files 17.0.3 didn't: ${others.join(', ')}`);
  const sha = createHash('sha256').update(execFileSync('unzip', ['-p', zip, 'skills/canva-instagram-post/SKILL.md'])).digest('hex');
  assert.ok(sha === INSTAGRAM_SHA256, `skills/canva-instagram-post/SKILL.md differs from the 17.0.3 file (sha256 ${sha.slice(0, 12)}…, 17.0.3 has ${INSTAGRAM_SHA256.slice(0, 12)}…)`);
});

test('plugin.json has the 17.0.3 fields in the 17.0.3 order', () => {
  const got = keyPaths(manifest);
  const missing = MANIFEST_KEYS.filter(k => !got.includes(k));
  const extra = got.filter(k => !MANIFEST_KEYS.includes(k));
  assert.ok(!missing.length, `plugin.json is missing ${missing.join(', ')}`);
  assert.ok(!extra.length, `plugin.json has fields 17.0.3 didn't: ${extra.join(', ')}`);
  const moved = got.findIndex((k, i) => k !== MANIFEST_KEYS[i]);
  assert.ok(moved === -1, `plugin.json field order differs from 17.0.3 at ${got[moved]}, where 17.0.3 has ${MANIFEST_KEYS[moved]}`);
});

test(`plugin.json is the ${MANIFEST_VERSION} file byte for byte, apart from the version`, () => {
  const sha = createHash('sha256').update(read('plugin.json').replace(/^(  "version": ")[^"]+"/m, `$1${MANIFEST_VERSION}"`)).digest('hex');
  assert.ok(sha === MANIFEST_SHA256, `plugin.json differs from the ${MANIFEST_VERSION} file beyond its version (sha256 ${sha.slice(0, 12)}…, ${MANIFEST_VERSION} has ${MANIFEST_SHA256.slice(0, 12)}…)`);
});

test('plugin.json keeps every value named here', () => {
  noDifferences('plugin.json', differences(manifest, SAME, MANIFEST_VERSION));
  const ui = manifest.extensions['com.openai'].interface;
  assert.ok(ui.longDescription === manifest.description, 'plugin.json: interface.longDescription no longer repeats description, as it did in 17.0.3');
  assert.ok(manifest.description.trim() && manifest.extensions['com.openai'].publication.release_notes.trim(), 'plugin.json: description or release notes are empty');
});

// developers.openai.com/plugins/deploy/submission
test("plugin.json fits OpenAI's listing limits", () => {
  const ui = manifest.extensions['com.openai'].interface;
  const over = [
    ui.displayName.length > 30 && `displayName is ${ui.displayName.length} characters (max 30)`,
    ui.shortDescription.length > 30 && `shortDescription is ${ui.shortDescription.length} characters (max 30)`,
    ui.longDescription.length > 4000 && `longDescription is ${ui.longDescription.length} characters (max 4000)`,
    ui.defaultPrompt.length > 3 && `defaultPrompt has ${ui.defaultPrompt.length} prompts (max 3)`,
    ...ui.defaultPrompt.map((p: string, i: number) => p.length > 128 && `defaultPrompt ${i + 1} is ${p.length} characters (max 128)`),
    manifest.keywords.length > 25 && `keywords has ${manifest.keywords.length} entries (max 25)`,
  ].filter(Boolean);
  assert.ok(!over.length, `plugin.json: ${over.join('; ')}`);
});

test("mcp.json connects to Canva's OpenAI server, as in 17.0.3", () => {
  noDifferences('mcp.json', differences(JSON.parse(read('mcp.json')), MCP, '17.0.3'));
});

test("LICENSE is the repo's LICENSE, as in 17.0.3", () => {
  assert.ok(read('LICENSE') === readFileSync(join(root, 'LICENSE'), 'utf8'), "the zip's LICENSE differs from the repo's LICENSE");
});
