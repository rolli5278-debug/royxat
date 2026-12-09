import { SECRET, BTN, admins, all, remove, say, tg, xlsxBuffer } from '../../lib.mjs';

// Telegram har bir xabarni shu manzilga yuboradi (webhook). Ulash: saytingiz/api/setup ni bir marta oching.
export const config = { path: '/api/telegram' };

export default async (req) => {
  if (req.headers.get('x-telegram-bot-api-secret-token') !== SECRET) return new Response('', { status: 403 });
  const u = await req.json();
  const chat = String(u.message?.chat.id ?? '');
  if (!chat) return new Response('ok');
  if (!admins.includes(chat)) { await say(chat, `Ruxsat yo'q. ID: ${chat}`, false); return new Response('ok'); }

  const text = u.message.text ?? '';
  const rows = await all();
  const del = text.match(/^\/ochir\s+([1-9]\d*)/); // /ochir 3 — Excel'dagi № bo'yicha o'chirish
  if (del) {
    const gone = rows[del[1] - 1];
    if (gone) await remove(gone);
    await say(chat, gone ? `O'chirildi: ${gone.ism}, ${gone.telefon}\nQoldi: ${rows.length - 1}` : `№${del[1]} topilmadi`);
  } else if (text === BTN || text.split(/[ @]/)[0] === '/excel') {
    const fd = new FormData();
    fd.set('chat_id', chat);
    fd.set('caption', `Jami: ${rows.length}`);
    fd.set('document', new Blob([xlsxBuffer(rows)]), `kompyuter-${new Date().toISOString().slice(0, 10)}.xlsx`);
    await tg('sendDocument', fd);
  } else {
    await say(chat, `Jami ro'yxatdan o'tganlar: ${rows.length}\nFaylni olish uchun pastdagi tugmani bosing.`);
  }
  return new Response('ok');
};
