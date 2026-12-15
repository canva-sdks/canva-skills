// A node:test reporter for GitHub Actions. Each failure becomes an error annotation
// titled with the test, so the PR's checks page says what broke, and the failed
// tests are listed again at the end, where GitHub opens the log.

const escape = (s: string, chars: RegExp) => s.replace(chars, c => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

export default async function* githubReporter(source: AsyncIterable<{ type: string; data: any }>) {
  const failed: string[] = [];
  let total = 0;
  for await (const { type, data } of source) {
    if ((type !== 'test:pass' && type !== 'test:fail') || data.nesting !== 0) continue;
    total++;
    if (type === 'test:pass') {
      yield `✔ ${data.name}\n`;
      continue;
    }
    failed.push(data.name);
    const error = data.details?.error?.cause ?? data.details?.error;
    const why = String(error?.message ?? error).slice(0, 4000);
    yield `✖ ${data.name}\n::error title=${escape(data.name, /[%\r\n:,]/g)}::${escape(why, /[%\r\n]/g)}\n`;
  }
  yield failed.length
    ? `\n${failed.length} of ${total} failed:\n${failed.map(name => `  ✖ ${name}\n`).join('')}`
    : `\nAll ${total} passed.\n`;
}
