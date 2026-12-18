// The ChatGPT upload zip keeps the layout OpenAI's portal accepts: only its own
// files at the root, the same manifest fields in the same order, and the same
// MCP config. Each failure
// message starts with what differs, since CI shows it as a PR annotation.
//
//   node --test test/chatgpt-zip.test.ts

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// OpenAI's upload layout.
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
// Every value each upload keeps. The version, and the copy written for the
// four skills (descriptions, keywords, prompts, release notes), may differ.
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
        shortDescription: 'Editable designs, made in chat',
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
// One line per value that differs from `want`, such as: mcpServers.canva.url is "x", expected "y".
const differences = (got: unknown, want: Obj, path: string[] = []): string[] => Object.entries(want).flatMap(([k, v]) => {
  if (isObj(v)) return differences(got, v, [...path, k]);
  const now = at(got, [...path, k]);
  return JSON.stringify(now) === JSON.stringify(v) ? [] : [`${[...path, k].join('.')} is ${JSON.stringify(now)}, expected ${JSON.stringify(v)}`];
});
const noDifferences = (file: string, lines: string[]) => assert.ok(!lines.length, `${file}: ${lines.join('; ')}`);

test('zip root is LICENSE, mcp.json, plugin.json, assets/logo.png', () => {
  const first = entries.slice(0, ROOT_FILES.length);
  assert.ok(first.join() === ROOT_FILES.join(), `the zip starts ${first.join(', ')}; expected ${ROOT_FILES.join(', ')}`);
});

test('zip holds nothing else but skills/<name>/SKILL.md and references', () => {
  const stray = entries.slice(ROOT_FILES.length).filter(e => !/^skills\/[a-z0-9-]+\/(SKILL\.md|references\/[^/]+\.md)$/.test(e));
  assert.ok(!stray.length, `files the upload has no place for: ${stray.join(', ')}`);
});

test("zip has exactly Codex's skills, each named for its folder", () => {
  const zipped = [...new Set(entries.filter(e => e.startsWith('skills/')).map(e => e.split('/')[1]))].sort();
  const codex = readdirSync(join(root, 'plugins/canva-codex/skills')).sort();
  assert.ok(zipped.join() === codex.join(), `the zip has ${zipped.join(', ')}; plugins/canva-codex/skills has ${codex.join(', ')}`);
  const misnamed = zipped.filter(name => !new RegExp(`^---\\n[\\s\\S]*?^name:\\s*${name}\\s*$`, 'm').test(read(`skills/${name}/SKILL.md`)));
  assert.ok(!misnamed.length, `SKILL.md name doesn't match its folder: ${misnamed.join(', ')}`);
});

test('canva-instagram-post is SKILL.md alone', () => {
  const others = entries.filter(e => e.startsWith('skills/canva-instagram-post/') && e !== 'skills/canva-instagram-post/SKILL.md');
  assert.ok(!others.length, `skills/canva-instagram-post holds extra files: ${others.join(', ')}`);
});

test('plugin.json has the expected fields in the expected order', () => {
  const got = keyPaths(manifest);
  const missing = MANIFEST_KEYS.filter(k => !got.includes(k));
  const extra = got.filter(k => !MANIFEST_KEYS.includes(k));
  assert.ok(!missing.length, `plugin.json is missing ${missing.join(', ')}`);
  assert.ok(!extra.length, `plugin.json has unexpected fields: ${extra.join(', ')}`);
  const moved = got.findIndex((k, i) => k !== MANIFEST_KEYS[i]);
  assert.ok(moved === -1, `plugin.json field order differs at ${got[moved]}, where ${MANIFEST_KEYS[moved]}`);
});

test('plugin.json keeps every fixed value; the version and the skill copy may change', () => {
  noDifferences('plugin.json', differences(manifest, SAME));
  const ui = manifest.extensions['com.openai'].interface;
  assert.ok(ui.longDescription === manifest.description, 'plugin.json: interface.longDescription no longer repeats description');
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

test("mcp.json connects to Canva's OpenAI server", () => {
  noDifferences('mcp.json', differences(JSON.parse(read('mcp.json')), MCP));
});

test("LICENSE is the repo's LICENSE", () => {
  assert.ok(read('LICENSE') === readFileSync(join(root, 'LICENSE'), 'utf8'), "the zip's LICENSE differs from the repo's LICENSE");
});
