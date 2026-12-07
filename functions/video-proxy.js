const UPSTREAM_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, If-Range, Content-Type',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
    'Access-Control-Max-Age': '86400',
  };
}

export async function onRequest({ request }) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders() });
  }

  const reqUrl = new URL(request.url);
  const target = reqUrl.searchParams.get('url');

  if (!target || !target.startsWith('https://')) {
    return new Response('Invalid URL', { status: 400, headers: corsHeaders() });
  }

  try {
    new URL(target);
  } catch {
    return new Response('Invalid URL', { status: 400, headers: corsHeaders() });
  }

  // ব্রাউজারের Referer/Origin/Cookie/sec-fetch-* হেডার বাদ দিয়ে শুধু ক্লিন হেডার পাঠানো
  const upstreamHeaders = new Headers();
  upstreamHeaders.set('Referer', 'https://movieboxhd.net/');
  upstreamHeaders.set('Origin', 'https://movieboxhd.net');
  upstreamHeaders.set('User-Agent', UPSTREAM_UA);

  const range = request.headers.get('Range');
  if (range) upstreamHeaders.set('Range', range);

  const ifRange = request.headers.get('If-Range');
  if (ifRange) upstreamHeaders.set('If-Range', ifRange);

  const upstream = await fetch(target, {
    method: request.method,
    headers: upstreamHeaders,
    redirect: 'follow',
  });

  const respHeaders = new Headers(corsHeaders());
  const passHeaders = ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges'];
  for (const h of passHeaders) {
    const val = upstream.headers.get(h);
    if (val) respHeaders.set(h, val);
  }
  if (!respHeaders.has('Content-Type') && upstream.ok) {
    respHeaders.set('Content-Type', 'video/mp4');
  }
  if (!respHeaders.has('Accept-Ranges') && upstream.ok) {
    respHeaders.set('Accept-Ranges', 'bytes');
  }

  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: respHeaders,
  });
}
