// Cloudflare Worker for option B in DISCORD.md. Not part of the site itself.
// Variables: WEBHOOK (secret, the Discord address for stats), FEEDBACK_WEBHOOK
// (secret, optional, the one for feedback) and SITE (allowed origin).
export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.SITE,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST, PATCH',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (!['POST', 'PATCH'].includes(request.method) || request.headers.get('Origin') !== env.SITE) return new Response(null, { status: 403 });
    const { username, content, embeds } = await request.json().catch(() => ({}));
    // Only what the app itself writes gets through: feedback with a player's
    // name, or the card of a game.
    const id = new URL(request.url).pathname.match(/\/messages\/(\d+)$/)?.[1];
    const feedback = request.method === 'POST' && typeof username === 'string' && /^.{1,40}$/u.test(username)
      && typeof content === 'string' && /^[\s\S]{1,560}$/u.test(content);
    const card = Array.isArray(embeds) && embeds.length === 1 && !username && !content
      && /^(🧪 Test: )?(🟢 Game in progress|⏸️ Not playing right now|🏁 Game over)$/u.test(embeds[0]?.title)
      && JSON.stringify(embeds).length < 2500 && !/https?:/i.test(JSON.stringify(embeds));
    if (!feedback && !card || (request.method === 'PATCH' && !(card && id))) return new Response(null, { status: 400, headers: cors });
    const hook = (feedback && env.FEEDBACK_WEBHOOK) || env.WEBHOOK;
    const answer = await fetch(id ? `${hook}/messages/${id}` : `${hook}?wait=true`, {
      method: request.method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(feedback ? { username, content } : { embeds }), allowed_mentions: { parse: [] } }),
    });
    const message = await answer.json().catch(() => ({}));
    return new Response(JSON.stringify({ id: message.id }), { status: answer.status, headers: { ...cors, 'Content-Type': 'application/json' } });
  },
};
