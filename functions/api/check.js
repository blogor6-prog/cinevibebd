export async function onRequest(context) {
  const { request } = context;
  const cors = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS'
  };
  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: cors });
  }

  const url = new URL(request.url);
  const target = (url.searchParams.get('url') || '').trim();
  const send = (obj) => new Response(JSON.stringify(obj), { headers: cors });

  if (!/^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(target)) {
    return send({ ok: true, expired: true, reason: 'ভুল বা অকার্যকর URL' });
  }

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    let res = await fetch(target, {
      method: 'HEAD',
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    clearTimeout(t);

    if (res.status === 405 || res.status === 403 || res.status === 501) {
      const ctrl2 = new AbortController();
      const t2 = setTimeout(() => ctrl2.abort(), 9000);
      res = await fetch(target, {
        method: 'GET',
        redirect: 'follow',
        signal: ctrl2.signal,
        headers: {
          'Range': 'bytes=0-4095',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });
      clearTimeout(t2);
    }

    if (res.status === 404 || res.status === 410 || res.status === 451 || res.status >= 500) {
      return send({ ok: true, expired: true, reason: `HTTP ${res.status} (লিংক নষ্ট)` });
    }

    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (/\.(mp4|mkv|webm|mov|m3u8)(\?|$)/i.test(target) && ctype.includes('text/html')) {
      return send({ ok: true, expired: true, reason: 'ভিডিও মুছে গেছে (HTML)' });
    }

    if (ctype.includes('text/html') && /(drive\.google\.com|streamtape|dood|mixdrop|filemoon|vidsrc)/i.test(target)) {
      const txtRes = await fetch(target, {
        method: 'GET',
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
      });
      if (txtRes.status === 404 || txtRes.status === 410) {
        return send({ ok: true, expired: true, reason: `HTTP ${txtRes.status}` });
      }
      const html = (await txtRes.text()).slice(0, 25000).toLowerCase();
      if (
        html.includes('sorry, the file you have requested does not exist') ||
        html.includes('file was deleted') ||
        html.includes('video has been removed') ||
        html.includes('no longer available') ||
        html.includes('this file does not exist')
      ) {
        return send({ ok: true, expired: true, reason: 'ফাইল মুছে গেছে' });
      }
    }

    return send({ ok: true, expired: false, reason: `সচল (${res.status})` });
  } catch (err) {
    return send({
      ok: true,
      expired: err.name !== 'AbortError',
      reason: err.name === 'AbortError' ? 'Timeout (স্লো সার্ভার)' : 'সার্ভার/ডোমেইন বন্ধ'
    });
  }
}
