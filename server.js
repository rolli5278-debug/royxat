// Ishga tushirish: node --env-file=.env server.js
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';

const { ADMIN_IDS = '', PORT = 3000, DATA_FILE = './data.json' } = process.env;
const admins = ADMIN_IDS.split(',').map((s) => s.trim()).filter(Boolean);
const dataDir = path.dirname(DATA_FILE); // Render'da doimiy disk: DATA_FILE=/var/data/data.json

// Kurslar: har birining o'z sahifasi (path), o'z boti (token) va o'z fayli bor
const COURSES = [
  { path: '/', title: "Ro'yxatdan o'tish", token: process.env.BOT_TOKEN,
    db: DATA_FILE, group: 'https://t.me/turktili_ku', file: 'royxat' },
  { path: '/kompyuter', title: "Kompyuter savodxonligi kursiga ro'yxatdan o'tish", token: process.env.BOT_TOKEN_KOMPYUTER,
    db: path.join(dataDir, 'data-kompyuter.json'), group: process.env.GROUP_KOMPYUTER, file: 'kompyuter' },
];

// Forma maydonlari shu yerda: [kalit, sarlavha, majburiymi]
const FIELDS = [
  ['ism', 'Ism-familiya', true],
  ['telefon', 'Telefon', true],
  ['izoh', 'Izoh', false],
];

const pageHtml = (c) => `<!doctype html><html lang="uz"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${c.title}</title>
<style>body{font:16px system-ui;max-width:420px;margin:0 auto;padding:24px 16px}
input,textarea,button{width:100%;box-sizing:border-box;font:inherit;padding:12px;margin:6px 0 14px;border:1px solid #bbb;border-radius:8px}
button{background:#2563eb;color:#fff;border:0}p{min-height:1.4em}</style>
<h2>${c.title}</h2>
<form id=f>${FIELDS.map(([k, label, req]) =>
  `<label>${label}${req ? ' *' : ''}${k === 'izoh'
    ? `<textarea name=${k} maxlength=500></textarea>`
    : `<input name=${k} maxlength=100 ${req ? 'required' : ''} ${k === 'telefon' ? 'type=tel placeholder="+998 90 123 45 67"' : ''}>`}</label>`).join('')}
<button>Yuborish</button><p id=m></p></form>
<script>f.onsubmit=async e=>{e.preventDefault();m.textContent='...';
const r=await fetch('${c.api}',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(f)))});
if(r.ok||r.status==409){f.reset();m.innerHTML=(r.ok?'✅ Ro\\'yxatdan o\\'tdingiz, rahmat!':'ℹ️ Siz allaqachon ro\\'yxatdan o\\'tgansiz.')${c.group
  ? `+'<br><br><a href="${c.group}" style="display:block;text-align:center;background:#229ed9;color:#fff;padding:12px;border-radius:8px;text-decoration:none">Telegram guruhiga qo\\'shilish</a>'` : ''}}else m.textContent='❌ '+(await r.text())}</script>`;

// ---------- Telegram ----------
const BTN = '📥 Excel olish';
const keyboard = JSON.stringify({ keyboard: [[{ text: BTN }]], resize_keyboard: true });

for (const c of COURSES) {
  // ponytail: JSON fayl, sinxron yozuv — minglab yozuvgacha yetadi; undan keyin sqlite
  c.rows = fs.existsSync(c.db) ? JSON.parse(fs.readFileSync(c.db, 'utf8')) : [];
  c.save = () => fs.writeFileSync(c.db, JSON.stringify(c.rows));
  c.api = c.path === '/' ? '/api/register' : `${c.path}/api/register`;
  c.page = pageHtml(c);
  c.tg = (method, body) =>
    fetch(`https://api.telegram.org/bot${c.token}/${method}`, { method: 'POST', body }).then((r) => r.json());
  c.say = (chat_id, text, admin = true) =>
    c.tg('sendMessage', new URLSearchParams(admin ? { chat_id, text, reply_markup: keyboard } : { chat_id, text }));
}

function xlsxBuffer(rows) {
  const ws = XLSX.utils.json_to_sheet(rows.map((r, i) => ({
    '№': i + 1, ...Object.fromEntries(FIELDS.map(([k, label]) => [label, r[k]])), Vaqt: r.vaqt,
  })));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Ro'yxat");
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

async function sendExcel(c, chat_id) {
  const fd = new FormData();
  fd.set('chat_id', chat_id);
  fd.set('caption', `Jami: ${c.rows.length}`);
  fd.set('document', new Blob([xlsxBuffer(c.rows)]), `${c.file}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  await c.tg('sendDocument', fd);
}

async function poll(c) {
  let offset = 0;
  for (;;) {
    try {
      const res = await c.tg('getUpdates', new URLSearchParams({ offset, timeout: 30 }));
      if (!res.ok) throw new Error(res.description); // noto'g'ri token va h.k.
      for (const u of res.result) {
        offset = u.update_id + 1;
        const chat = String(u.message?.chat.id ?? '');
        if (!chat) continue;
        if (!admins.includes(chat)) { await c.say(chat, `Ruxsat yo'q. ID: ${chat}`, false); continue; }
        const text = u.message.text ?? '';
        const del = text.match(/^\/ochir\s+([1-9]\d*)/); // /ochir 3 — Excel'dagi № bo'yicha o'chirish
        if (del) {
          const [gone] = c.rows.splice(del[1] - 1, 1);
          if (gone) c.save();
          await c.say(chat, gone ? `O'chirildi: ${gone.ism}, ${gone.telefon}\nQoldi: ${c.rows.length}` : `№${del[1]} topilmadi`);
        } else if (text === BTN || text.split(/[ @]/)[0] === '/excel') await sendExcel(c, chat);
        else await c.say(chat, `Jami ro'yxatdan o'tganlar: ${c.rows.length}\nFaylni olish uchun pastdagi tugmani bosing.`);
      }
    } catch (e) {
      console.error(`poll ${c.path}:`, e.message);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

// ---------- HTTP ----------
http.createServer((req, res) => {
  const url = req.url.split('?')[0].replace(/(.)\/$/, '$1'); // /kompyuter/ == /kompyuter
  const c = COURSES.find((x) => x.path === url || x.api === url);
  if (!c) return res.writeHead(404).end();
  if (req.method === 'GET' && url === c.path) {
    return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(c.page);
  }
  if (req.method === 'POST' && url === c.api) {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 5000) req.destroy(); });
    req.on('end', () => {
      let d;
      try { d = JSON.parse(body); } catch { return res.writeHead(400).end("Noto'g'ri so'rov"); }
      const row = { vaqt: new Date().toLocaleString('sv', { timeZone: 'Asia/Tashkent' }) };
      for (const [k, label, req_] of FIELDS) {
        row[k] = String(d[k] ?? '').trim().slice(0, 500);
        if (req_ && !row[k]) return res.writeHead(400).end(`"${label}" to'ldirilmagan`);
      }
      if (!/^\+?[\d\s()-]{7,20}$/.test(row.telefon)) return res.writeHead(400).end("Telefon raqami noto'g'ri");
      const last9 = (s) => s.replace(/\D/g, '').slice(-9); // +998 90... va 90... bir xil raqam
      if (c.rows.some((r) => last9(r.telefon) === last9(row.telefon))) return res.writeHead(409).end('duplicate');
      c.rows.push(row);
      c.save();
      if (c.token) admins.forEach((a) => c.say(a, `🆕 №${c.rows.length}: ${row.ism}, ${row.telefon}`));
      res.writeHead(200).end('ok');
    });
    return;
  }
  res.writeHead(404).end();
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));

// Render bepul tarifi 15 daqiqa so'rovsiz uxlaydi — o'zimizga tashqi URL orqali so'rov yuborib uyg'oq turamiz
// ponytail: bepul tarifda ham ishlaydi (oyiga 750 soat yetadi); ma'lumot saqlanishi uchun baribir doimiy disk kerak
if (process.env.RENDER_EXTERNAL_URL) {
  setInterval(() => fetch(process.env.RENDER_EXTERNAL_URL).catch(() => {}), 10 * 60 * 1000);
}

for (const c of COURSES) if (c.token) poll(c); else console.warn(`${c.path}: bot tokeni yo'q — bot o'chiq`);
