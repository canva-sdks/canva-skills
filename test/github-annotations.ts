// A node:test reporter that turns each failing test into a GitHub error annotation,
// so a PR's checks page says which test broke and why without opening the log.

const escape = (s: string, chars: RegExp) => s.replace(chars, c => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

export default async function* githubAnnotations(source: AsyncIterable<{ type: string; data: any }>) {
  for await (const { type, data } of source) {
    if (type !== 'test:fail') continue;
    const error = data.details?.error?.cause ?? data.details?.error;
    const why = String(error?.message ?? error).slice(0, 2000);
    yield `::error title=${escape(data.name, /[%\r\n:,]/g)}::${escape(why, /[%\r\n]/g)}\n`;
  }
}
