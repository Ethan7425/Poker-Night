// Cloudflare Worker for option B in DISCORD.md. Not part of the site itself.
// Variables: WEBHOOK (secret, the Discord address) and SITE (allowed origin).
export default {
  async fetch(request, env) {
    const cors = { 'Access-Control-Allow-Origin': env.SITE, 'Access-Control-Allow-Headers': 'Content-Type' };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST' || request.headers.get('Origin') !== env.SITE) return new Response(null, { status: 403 });
    const { content } = await request.json().catch(() => ({}));
    // Only lines the app itself writes get through.
    if (!/^♠️ New game: [\w ,]{1,100}$/u.test(content || '')) return new Response(null, { status: 400, headers: cors });
    await fetch(env.WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    });
    return new Response(null, { status: 204, headers: cors });
  },
};
