import { BOT_TOKEN, SECRET, tg } from '../../lib.mjs';

// Deploydan keyin bir marta brauzerda oching: https://<sayt>.netlify.app/api/setup
export const config = { path: '/api/setup' };

export default async (req) => {
  if (!BOT_TOKEN) return new Response("BOT_TOKEN sozlanmagan (Netlify → Environment variables)", { status: 500 });
  const url = `${new URL(req.url).origin}/api/telegram`;
  const r = await tg('setWebhook', new URLSearchParams({ url, secret_token: SECRET, drop_pending_updates: 'true' }));
  return new Response(r.ok ? `✅ Bot ulandi: ${url}` : `❌ ${r.description}`, {
    status: r.ok ? 200 : 500, headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
};
