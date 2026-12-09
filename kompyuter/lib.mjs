import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import XLSX from 'xlsx';

// Netlify → Site configuration → Environment variables: BOT_TOKEN, ADMIN_IDS, GROUP_LINK
export const { BOT_TOKEN = '', ADMIN_IDS = '', GROUP_LINK = '' } = process.env;
export const admins = ADMIN_IDS.split(',').map((s) => s.trim()).filter(Boolean);
// Telegram webhook so'rovlari haqiqiyligini tekshirish uchun: tokendan olinadi, alohida sozlash shart emas
export const SECRET = createHash('sha256').update('wh:' + BOT_TOKEN).digest('hex').slice(0, 48);

export const FIELDS = [
  ['ism', 'Ism-familiya', true],
  ['telefon', 'Telefon', true],
  ['izoh', 'Izoh', false],
];

// Har bir ro'yxat alohida kalit: telefonning oxirgi 9 raqami (+998 90... va 90... bir xil)
export const last9 = (s) => s.replace(/\D/g, '').slice(-9);
const store = () => getStore({ name: 'kompyuter-royxat', consistency: 'strong' });
export const has = async (phone) => (await store().get(last9(phone))) !== null;
export const add = (row) => store().setJSON(last9(row.telefon), row);
export const remove = (row) => store().delete(last9(row.telefon));
export async function all() {
  const s = store();
  const { blobs } = await s.list();
  const rows = await Promise.all(blobs.map((b) => s.get(b.key, { type: 'json' })));
  return rows.filter(Boolean).sort((a, b) => a.vaqt.localeCompare(b.vaqt)); // № = ro'yxatdan o'tish tartibi
}

export const tg = (method, body) =>
  fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, { method: 'POST', body }).then((r) => r.json());
export const BTN = '📥 Excel olish';
const keyboard = JSON.stringify({ keyboard: [[{ text: BTN }]], resize_keyboard: true });
export const say = (chat_id, text, admin = true) =>
  tg('sendMessage', new URLSearchParams(admin ? { chat_id, text, reply_markup: keyboard } : { chat_id, text }));

export function xlsxBuffer(rows) {
  const ws = XLSX.utils.json_to_sheet(rows.map((r, i) => ({
    '№': i + 1, ...Object.fromEntries(FIELDS.map(([k, label]) => [label, r[k]])), Vaqt: r.vaqt,
  })));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Ro'yxat");
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
