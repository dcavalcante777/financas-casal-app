"use strict";
/* Leitura de comprovante Pix / nota fiscal por OCR (Tesseract.js), 100% no navegador.
   A imagem não é enviada nem guardada; só os campos extraídos preenchem o formulário. */

const CAT_HINTS = [
  [/supermerc|mercado|atacad|hortifruti|padaria|açougue|acougue|assa[ií]|carrefour|extra\b/i, "Mercado"],
  [/posto|combust|gasolina|etanol|uber|\b99\b|estaciona|pedagio|pedágio|sem parar/i, "Transporte"],
  [/farm[aá]c|drog|hospital|cl[ií]nica|laborat|odont|consulta|unimed/i, "Saúde"],
  [/restaur|lanchon|pizz|burger|ifood|sushi|caf[eé]|bar\b|churrasc/i, "Restaurante"],
  [/energia|enel|cpfl|light|sabesp|[aá]gua|internet|vivo|claro|\btim\b|oi\b|net\s?claro|g[aá]s/i, "Contas (luz/água/internet)"],
  [/aluguel|condom[ií]nio|imobili/i, "Moradia"],
  [/escola|curso|faculdade|livraria|mensalidade/i, "Educação"],
  [/cinema|teatro|ingresso|show|spotify|netflix/i, "Lazer"]
];
const MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const num = s => parseFloat(s.replace(/\./g, "").replace(",", "."));

function parseReceipt(raw, catNames = []) {
  const text = raw.replace(/\r/g, "").replace(/[ \t]+/g, " ");
  const out = {};

  // valor: prioriza "valor/total" próximo de um número; senão, maior valor com R$; senão, maior número com centavos
  let m = text.match(/(?:valor(?:\s+(?:total|pago|da transa[cç][aã]o|a pagar))?|total(?:\s+a\s+pagar)?)[^\d\n]{0,25}(?:R\$)?\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i);
  if (m) out.amount = num(m[1]);
  else {
    const rs = [...text.matchAll(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/gi)].map(x => num(x[1]));
    const any = [...text.matchAll(/(\d{1,3}(?:\.\d{3})*,\d{2})\b/g)].map(x => num(x[1]));
    const pool = rs.length ? rs : any;
    if (pool.length) out.amount = Math.max(...pool);
  }

  // data: dd/mm/aaaa, dd/mm/aa, "12 de agosto de 2025", "12 AGO 2025"
  const pad = n => String(n).padStart(2, "0");
  const ok = (d, mo, y) => d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 2000 && y <= 2100;
  let d = null;
  for (const x of text.matchAll(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/g)) {
    let y = +x[3]; if (y < 100) y += 2000;
    if (ok(+x[1], +x[2], y)) { d = `${y}-${pad(x[2])}-${pad(x[1])}`; break; }
  }
  if (!d) for (const x of text.matchAll(/\b(\d{1,2})\s*(?:de\s+)?([a-zç]{3,9})\.?\s*(?:de\s+)?(\d{4})\b/gi)) {
    const mo = MESES[x[2].slice(0, 3).toLowerCase()];
    if (mo && ok(+x[1], mo, +x[3])) { d = `${x[3]}-${pad(mo)}-${pad(x[1])}`; break; }
  }
  if (d) out.date = d;

  // descrição: destinatário do Pix ou estabelecimento da nota
  const lines = text.split("\n").map(s => s.trim()).filter(Boolean);
  const clean = s => s.replace(/[^\p{L}\p{N} .&'\-\/]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 50);
  const pix = text.match(/(?:para|destino|favorecido|recebedor|nome do recebedor|benefici[aá]rio)\s*[:\n]\s*([^\n]{3,60})/i);
  if (pix && clean(pix[1]).length >= 3) out.desc = "Pix para " + clean(pix[1]);
  else {
    const first = lines.find(l => (l.match(/\p{L}/gu) || []).length >= 4 && !/cnpj|cpf|nota|nfc|danfe|cupom|documento/i.test(l));
    if (first) out.desc = clean(first);
  }

  // categoria sugerida (só entre as que existem)
  const hay = (out.desc || "") + " " + text;
  for (const [re, cat] of CAT_HINTS) if (re.test(hay) && catNames.includes(cat)) { out.cat = cat; break; }
  return out;
}

/* ---------- interface ---------- */
let tessPromise;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve();
  return tessPromise ||= new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
    s.onload = res; s.onerror = () => { tessPromise = null; rej(new Error("Sem conexão para carregar o leitor (OCR).")); };
    document.head.appendChild(s);
  });
}

if (typeof document !== "undefined" && document.getElementById("scanBtn")) {
  const msg = t => document.getElementById("scanMsg").textContent = t;
  document.getElementById("scanBtn").onclick = () => document.getElementById("scanFile").click();
  document.getElementById("scanFile").onchange = async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return msg("Envie uma imagem (foto ou print). PDFs ainda não são lidos.");
    try {
      msg("Carregando leitor…"); await loadTesseract();
      const r = await Tesseract.recognize(f, "por", { logger: p => { if (p.status === "recognizing text") msg(`Lendo imagem… ${Math.round(p.progress * 100)}%`); } });
      const d = parseReceipt(r.data.text, S.cats.filter(c => c.type === "exp" && !c.off).map(c => c.name));
      const found = [];
      if (d.amount) { form.amount.value = d.amount.toFixed(2); found.push("valor"); }
      if (d.date) { form.date.value = d.date; found.push("data"); }
      if (d.desc) { form.desc.value = d.desc; found.push("descrição"); }
      form.type.value = "exp"; fillCats("exp", d.cat);
      if (d.cat) found.push("categoria");
      form.paid.checked = true;
      form.who.value = ""; // sempre perguntar quem
      msg(found.length ? `Li: ${found.join(", ")}. Confira os campos e escolha quem fez o gasto.` : "Não consegui ler dados nessa imagem. Tente uma foto mais nítida ou preencha manualmente.");
    } catch (err) { msg(err.message || "Falha ao ler a imagem."); }
  };
}
if (typeof module !== "undefined") module.exports = { parseReceipt };
