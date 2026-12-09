// Serves the bare repos in a folder over smart HTTP, through git http-backend,
// so the install tests can add a git marketplace the way users add GitHub.
// Prints the port it listens on, then serves until killed.
//
//   node scripts/git-http-server.ts <folder>

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

const root = process.argv[2];
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const git = spawn('git', ['http-backend'], {
    env: {
      ...process.env,
      GIT_PROJECT_ROOT: root,
      GIT_HTTP_EXPORT_ALL: '1',
      PATH_INFO: decodeURIComponent(url.pathname),
      QUERY_STRING: url.search.slice(1),
      REQUEST_METHOD: req.method ?? 'GET',
      CONTENT_TYPE: req.headers['content-type'] ?? '',
      HTTP_CONTENT_ENCODING: req.headers['content-encoding'] ?? '',
      GIT_PROTOCOL: (req.headers['git-protocol'] as string | undefined) ?? '',
      REMOTE_ADDR: '127.0.0.1',
    },
  });
  req.pipe(git.stdin);

  // CGI output: headers, a blank line, then the body.
  let head = Buffer.alloc(0);
  let sent = false;
  git.stdout.on('data', (chunk: Buffer) => {
    if (sent) return res.write(chunk);
    head = Buffer.concat([head, chunk]);
    const end = head.indexOf('\r\n\r\n');
    if (end < 0) return;
    let status = 200;
    for (const line of head.subarray(0, end).toString().split('\r\n')) {
      const i = line.indexOf(':');
      const name = line.slice(0, i).trim();
      const value = line.slice(i + 1).trim();
      if (name.toLowerCase() === 'status') status = parseInt(value, 10);
      else res.setHeader(name, value);
    }
    res.writeHead(status);
    sent = true;
    res.write(head.subarray(end + 4));
  });
  git.on('close', () => res.end());
});
server.listen(0, '127.0.0.1', () => console.log((server.address() as AddressInfo).port));
