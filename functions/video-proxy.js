export async function onRequestGet({ request }) {
  const reqUrl = new URL(request.url);
  const target = reqUrl.searchParams.get('url');

  if (!target || !target.startsWith('https://')) {
    return new Response('Invalid URL', { status: 400 });
  }

  const headers = new Headers({
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36',
    'Referer': 'https://movieboxhd.net/',
    'Origin': 'https://movieboxhd.net',
  });

  const range = request.headers.get('Range');
  if (range) headers.set('Range', range);

  const upstream = await fetch(target, { headers, redirect: 'follow' });

  const respHeaders = new Headers(upstream.headers);
  respHeaders.set('Access-Control-Allow-Origin', '*');
  respHeaders.delete('Content-Security-Policy');

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: respHeaders,
  });
}
