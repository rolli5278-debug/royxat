import { FIELDS, GROUP_LINK, BOT_TOKEN, admins, has, add, all, say } from '../../lib.mjs';

export const config = { path: '/api/register' };

export default async (req) => {
  if (req.method !== 'POST') return new Response('', { status: 405 });
  const text = await req.text();
  if (text.length > 5000) return new Response("Juda katta so'rov", { status: 413 });
  let d;
  try { d = JSON.parse(text); } catch { return new Response("Noto'g'ri so'rov", { status: 400 }); }
  const row = { vaqt: new Date().toLocaleString('sv', { timeZone: 'Asia/Tashkent' }) };
  for (const [k, label, req_] of FIELDS) {
    row[k] = String(d[k] ?? '').trim().slice(0, 500);
    if (req_ && !row[k]) return new Response(`"${label}" to'ldirilmagan`, { status: 400 });
  }
  if (!/^\+?[\d\s()-]{7,20}$/.test(row.telefon)) return new Response("Telefon raqami noto'g'ri", { status: 400 });
  if (await has(row.telefon)) return Response.json({ group: GROUP_LINK }, { status: 409 });
  await add(row);
  if (BOT_TOKEN) {
    const n = (await all()).length;
    await Promise.all(admins.map((a) => say(a, `🆕 №${n}: ${row.ism}, ${row.telefon}`).catch(() => {})));
  }
  return Response.json({ group: GROUP_LINK });
};
