import http from 'node:http';
import { Readable } from 'node:stream';

const PORT = Number(process.env.PORT || 3000);
const UPSTREAM_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36';

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, If-Range, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
  res.setHeader('Access-Control-Max-Age', '86400');
}

const server = http.createServer(async (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (reqUrl.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end('Method Not Allowed');
    return;
  }

  const target = reqUrl.searchParams.get('url');
  if (!target || !target.startsWith('https://')) {
    res.writeHead(400);
    res.end('Invalid URL');
    return;
  }

  try {
    new URL(target);
  } catch {
    res.writeHead(400);
    res.end('Invalid URL');
    return;
  }

  const ctrl = new AbortController();
  req.on('close', () => ctrl.abort());

  try {
    const upstreamHeaders = new Headers();
    upstreamHeaders.set('Referer', 'https://movieboxhd.net/');
    upstreamHeaders.set('Origin', 'https://movieboxhd.net');
    upstreamHeaders.set('User-Agent', UPSTREAM_UA);

    if (req.headers.range) upstreamHeaders.set('Range', req.headers.range);
    if (req.headers['if-range']) upstreamHeaders.set('If-Range', req.headers['if-range']);

    const upstream = await fetch(target, {
      method: req.method,
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: ctrl.signal,
    });

    const outHeaders = {};
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
      const v = upstream.headers.get(h);
      if (v) outHeaders[h] = v;
    }
    if (!outHeaders['content-type'] && upstream.ok) outHeaders['content-type'] = 'video/mp4';
    if (!outHeaders['accept-ranges'] && upstream.ok) outHeaders['accept-ranges'] = 'bytes';

    res.writeHead(upstream.status, outHeaders);

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(502);
      res.end(`Upstream error: ${err.message}`);
    }
  }
});

server.listen(PORT, () => {
  console.log(`CinePulse proxy running on port ${PORT}`);
});
