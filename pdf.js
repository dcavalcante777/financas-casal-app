"use strict";
/* Baixar as listas (mercado e desejos) em PDF. O arquivo é montado aqui mesmo, sem biblioteca,
   então funciona sem internet. Usa helpers do app.js só em tempo de execução. */

// larguras da fonte Helvetica (caracteres 32 a 126), para quebrar linhas e alinhar valores à direita
const HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const WINANSI = { "€": 128, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151 };
// deixa só o que a fonte do PDF sabe desenhar (acentos sim, emojis não)
const pdfText = s => [...String(s).normalize("NFC").replace(/[\u00a0\u202f\s]/g, " ")].map(c => {
  const n = c.codePointAt(0);
  return WINANSI[c] ? String.fromCharCode(WINANSI[c]) : (n >= 32 && n < 127) || (n > 127 && n < 256) ? c : "";
}).join("").replace(/ {2,}/g, " ").trim();
const textW = (s, size) => [...s].reduce((a, c) => a + (HELV[c.normalize("NFD").charCodeAt(0) - 32] || 556), 0) * size / 1000;
function wrapText(s, size, width) {
  const lines = []; let cur = "";
  pdfText(s).split(" ").forEach(w => {
    if (cur && textW(cur + " " + w, size) > width) { lines.push(cur); cur = ""; }
    cur = cur ? cur + " " + w : w;
    while (textW(cur, size) > width) { // palavra maior que a coluna
      let n = cur.length - 1; while (n > 1 && textW(cur.slice(0, n), size) > width) n--;
      lines.push(cur.slice(0, n)); cur = cur.slice(n);
    }
  });
  if (cur || !lines.length) lines.push(cur);
  return lines;
}

/* cols: [{ t: título, x, w, right }]; sections: [{ title, rows: [{ done, cells }], total }] */
function buildListPdf({ title, sub, cols, sections }) {
  const L = 40, R = 555, pages = []; let ops, y;
  const put = (s, x, yy, size, bold, color = "0.06 0.09 0.16") => ops.push(`BT ${color} rg /F${bold ? 2 : 1} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${pdfText(s).replace(/[\\()]/g, "\\$&")}) Tj ET`);
  const cell = (s, c, yy, size, bold, color) => put(s, c.right ? c.x + c.w - textW(pdfText(s), size) : c.x, yy, size, bold, color);
  const line = (yy, g) => ops.push(`${g} G 0.6 w ${L} ${yy.toFixed(2)} m ${R} ${yy.toFixed(2)} l S`);
  const newPage = () => { ops = []; pages.push(ops); y = 790; };
  const head = () => { cols.forEach(c => cell(c.t, c, y, 9, true, "0.39 0.45 0.55")); line(y - 6, 0.7); y -= 22; };
  newPage();
  put(title, L, y, 20, true, "0.12 0.23 0.54"); y -= 18;
  put(sub, L, y, 10, false, "0.39 0.45 0.55"); y -= 30;
  sections.filter(s => s.rows.length).forEach(s => {
    if (y < 130) newPage();
    put(s.title, L, y, 13, true); y -= 20; head();
    s.rows.forEach(r => {
      const cells = r.cells.map((v, i) => cols[i].right ? [pdfText(v)] : wrapText(v, 11, cols[i].w));
      const h = Math.max(...cells.map(c => c.length)) * 14 + 8;
      if (y - h < 50) { newPage(); head(); }
      ops.push(`0.4 G 0.9 w ${L} ${(y - 1.5).toFixed(2)} 10 10 re S`); // caixinha para marcar
      if (r.done) ops.push(`0.09 0.64 0.29 RG 1.6 w ${L + 2} ${(y + 3.5).toFixed(2)} m ${L + 4.5} ${(y + 0.7).toFixed(2)} l ${L + 8.5} ${(y + 6.5).toFixed(2)} l S`);
      cells.forEach((ls, i) => ls.forEach((t, n) => cell(t, cols[i], y - n * 14, 11, false)));
      line(y - h + 9, 0.9); y -= h + 3;
    });
    if (s.total) { put(s.total, R - textW(pdfText(s.total), 11) * 1.06, y - 2, 11, true); y -= 14; }
    y -= 20;
  });
  pages.forEach((p, i) => { ops = p; const t = `Página ${i + 1} de ${pages.length}`; put(t, R - textW(t, 8), 28, 8, false, "0.39 0.45 0.55"); });

  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    ...["Helvetica", "Helvetica-Bold"].map(f => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)];
  pages.forEach((p, i) => {
    const body = p.join("\n");
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  let out = "%PDF-1.4\n"; const at = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, c => c.charCodeAt(0)); // 1 caractere = 1 byte
}

function listPdf(kind) {
  const wish = kind === "wish", items = wish ? wishItems() : shopItems();
  const val = i => (+i.price || 0) * (wish ? 1 : +i.qty || 1), money = v => v ? brl(v) : "–";
  const rows = done => items.map((i, n) => ({ i, n: n + 1 })).filter(x => !!x.i.done === done).map(({ i, n }) => ({
    sector: wish?"":sectorOf(i), done, v: val(i), cells: wish ? [String(n), i.name, PRIO[i.prio || 2][0], name(i.who ?? "2"), money(val(i))]
      : [String(n), i.name, String(+i.qty || 1), money(+i.price), money(val(i))]
  }));
  const section = (title, r) => { const t = r.reduce((a, x) => a + x.v, 0); return { title, rows: r, total: t ? "Total: " + brl(t) : "" }; };
  return buildListPdf({
    title: wish ? "Lista de desejos" : "Lista de mercado",
    sub: `Finanças a Dois · ${todayStr.split("-").reverse().join("/")} · ${items.length} ${items.length === 1 ? "item" : "itens"}`,
    cols: wish ? [{ t: "Nº", x: 60, w: 26 }, { t: "Desejo", x: 90, w: 215 }, { t: "Prioridade", x: 315, w: 60 }, { t: "Quem", x: 380, w: 85 }, { t: "Valor", x: 470, w: 85, right: true }]
      : [{ t: "Nº", x: 60, w: 26 }, { t: "Item", x: 90, w: 230 }, { t: "Qtd", x: 325, w: 40, right: true }, { t: "Valor un.", x: 375, w: 85, right: true }, { t: "Total", x: 470, w: 85, right: true }],
    sections: !wish ? [...sectors().map(k=>section(k,rows(false).filter(r=>r.sector===k))).filter(s=>s.rows.length),section("No carrinho",rows(true))] : [section(wish ? "Desejos" : "Para comprar", rows(false)), section(wish ? "Já realizados" : "No carrinho", rows(true))]
  });
}

function downloadList(kind) {
  if (!(kind === "wish" ? S.wishes : S.shop).length) return alert("A lista está vazia. Adicione um item antes de baixar.");
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([listPdf(kind)], { type: "application/pdf" }));
  a.href = url; a.download = `lista-${kind === "wish" ? "desejos" : "mercado"}-${todayStr}.pdf`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
