"use strict";
/* Telas: Lançamentos, Metas, Relatórios (Geral / Projeções) e Categorias.
   Carregado antes do app.js; só usa helpers do app.js em tempo de execução. */

const ICONS = ["🏠","🛒","💡","🚗","🩺","🎬","🍽️","🎓","✈️","🛍️","📦","💰","💵","📈","🐶","👶","📱","🎁","⛽","🧾","💳","🏋️","☕","🔧"];
const monthName = k => monthLabel(k).split(" ")[0];
// Cor de texto equivalente à cor de uma barra de progresso, legível em todos os temas.
const toneText = c => ({ "#dc2626": "var(--red)", "#d97706": "var(--amber)", "#16a34a": "var(--green)", "#2563eb": "var(--blue)" })[c] || "var(--mut)";
const isRecurring = t => !!(t.fixed || t.inst);

const catBadge = (cat, who) => {
  const c = catOf(cat);
  return `<span class="cico" style="background:${c.color}22">${c.icon || "🏷️"}<span class="abadge">${avatar(who)}</span></span>`;
};

/* ---------- Lançamentos ---------- */
function vTx() {
  const arr = inMonth(ui.month).filter(t =>
    (!ui.fType || t.type === ui.fType) && (!ui.fWho || t.who === ui.fWho) &&
    (!ui.q || (t.desc + " " + t.cat).toLowerCase().includes(ui.q.toLowerCase())));
  arr.sort((a, b) => b.date.localeCompare(a.date));
  const chips = "";
  const filters = `<div class="filters">
    <input id="q" placeholder="Buscar no extrato" value="${esc(ui.q)}">
    <select id="fType"><option value="">Tudo</option><option value="exp" ${ui.fType === "exp" ? "selected" : ""}>Despesas</option><option value="inc" ${ui.fType === "inc" ? "selected" : ""}>Receitas</option></select>
    <select id="fWho"><option value="">Todos</option>${["0", "1", "2"].map(w => `<option value="${w}" ${ui.fWho === w ? "selected" : ""}>${esc(name(w))}</option>`).join("")}</select></div>`;
  if (!arr.length) return chips + filters + `<div class="empty">Nenhum lançamento. Toque em <b>+</b> para adicionar.</div>`;
  let html = "", last = "";
  arr.forEach(t => {
    if (t.date !== last) { last = t.date; html += `<div class="day">${new Date(t.date + "T12:00").toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}</div>`; }
    const late = !t.paid && t.date < todayStr;
    const st = t.type === "exp" ? (t.paid ? "Pago" : "Não pago") : (t.paid ? "Recebido" : "A receber");
    const sub = [esc(t.cat), t.inst ? `${t.inst}/${t.instTotal}` : "", t.fixed ? "↻ Fixo" : ""].filter(Boolean).join(" • ");
    html += `<div class="tx2 ${!t.paid ? (late ? "late" : "open") : ""}" data-act="edit" data-id="${t.id}">
      ${catBadge(t.cat, t.who)}
      <div class="m"><b>${esc(t.desc)}</b><small>${sub}</small></div>
      <div class="r"><div class="v ${t.type === "inc" ? "pos" : ""}">${t.type === "inc" ? "+" : ""}${brl(t.amount)}</div>
      <button class="st ${t.paid ? "ok" : late ? "late" : "open"}" data-act="toggle" data-id="${t.id}" title="Tocar para alternar">${st}</button></div></div>`;
  });
  return chips + filters + html;
}

/* ---------- Metas ---------- */
function goalChart(vals, labels, goal) {
  const W = 360, H = 150, p = 28, top = 16, bot = 22;
  const max = Math.max(goal || 0, ...vals, 1) * 1.15;
  const X = i => p + i * (W - 2 * p) / Math.max(1, vals.length - 1), Y = v => H - bot - v / max * (H - bot - top);
  const fmt = v => Math.round(v).toLocaleString("pt-BR");
  const grid = [0, .25, .5, .75, 1].map(f => `<line x1="${p}" x2="${W - 6}" y1="${Y(max * f)}" y2="${Y(max * f)}" stroke="#eef2f7"/><text x="${p - 4}" y="${Y(max * f) + 3}" font-size="7" text-anchor="end" fill="#94a3b8">${fmt(max * f)}</text>`).join("");
  const pts = vals.map((v, i) => `${X(i)},${Y(v)}`).join(" ");
  const dots = vals.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="#16a34a"/><text x="${X(i)}" y="${Y(v) - 6}" font-size="7.5" text-anchor="middle" fill="#475569">${fmt(v)}</text>`).join("");
  const lab = labels.map((l, i) => `<text x="${X(i)}" y="${H - 6}" font-size="8" text-anchor="middle" fill="#64748b">${l}</text>`).join("");
  const g = goal ? `<line x1="${p}" x2="${W - 6}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="#dc2626" stroke-dasharray="5 4"/><text x="${W - 6}" y="${Y(goal) - 4}" font-size="8" text-anchor="end" fill="#dc2626">Meta: ${brl(goal)}</text>` : "";
  return `<svg class="svgc" viewBox="0 0 ${W} ${H}">${grid}${g}<polyline points="${pts}" fill="none" stroke="#16a34a" stroke-width="2"/>${dots}${lab}</svg>
  <div class="note" style="display:flex;gap:14px"><span><b style="color:#16a34a">━</b> Gastos reais</span><span><b style="color:#dc2626">╍</b> Meta</span></div>`;
}

function vGoals() {
  const spent = Object.fromEntries(byCategory(inMonth(ui.month), "exp").map(i => [i.cat, i.v]));
  const cats = S.cats.filter(c => c.type === "exp" && !c.off);
  const totalGoal = cats.reduce((a, c) => a + (+S.goals[c.name] || 0), 0), totalSpent = cats.reduce((a, c) => a + (spent[c.name] || 0), 0);
  const keys = [-4, -3, -2, -1, 0].map(n => shiftMonth(ui.month, n));
  const rows = cats.map(c => {
    const g = +S.goals[c.name] || 0, s = spent[c.name] || 0, p = g ? s / g : 0, open = !!ui.goalOpen[c.name];
    const col = !g ? "#94a3b8" : p > 1 ? "#dc2626" : p > .8 ? "#d97706" : "#16a34a";
    const chart = open ? goalChart(keys.map(k => inMonth(k).filter(t => t.type === "exp" && t.cat === c.name).reduce((a, t) => a + t.amount, 0)), keys.map(k => monthShort(+k.slice(0, 4), +k.slice(5) - 1)), g) : "";
    return `<div class="card goal"><div class="h"><span class="who"><span class="cico sm" style="background:${c.color}22">${c.icon || "🏷️"}</span> ${esc(c.name)}</span>
      <input type="number" min="0" step="10" placeholder="Definir meta" data-goal="${esc(c.name)}" value="${g || ""}"></div>
      <div class="bar"><i style="width:${Math.min(100, p * 100)}%;background:${col}"></i></div>
      <div class="gl"><small>Gastos: ${brl(s)}${g ? ` · ${p > 1 ? `<b class="neg">estourou ${brl(s - g)}</b>` : `restam ${brl(g - s)}`}` : ""}</small><small style="color:${toneText(col)};font-weight:700">${g ? pct(p) : ""}</small></div>
      <div style="text-align:center;margin-top:8px"><button class="pillbtn" data-act="goalchart" data-c="${esc(c.name)}">${open ? "Ocultar" : "Mostrar progresso mensal"}</button></div>
      ${open ? `<div style="margin-top:10px"><b style="font-size:13px">Progresso mensal</b>${chart}</div>` : ""}</div>`;
  }).join("");
  return `<div class="card hero"><div class="lbl">Gasto do mês vs. soma das metas</div><div class="big">${brl(totalSpent)} <span class="lbl">/ ${brl(totalGoal)}</span></div></div>
  <div class="grid two">${rows}</div>
  <p class="note">As metas valem para todos os meses. Verde: dentro da meta · amarelo: acima de 80% · vermelho: estourou.</p>`;
}

/* ---------- Relatórios ---------- */
function vReports() {
  const tabs = `<div class="seg2"><button class="${ui.repTab === "geral" ? "on" : ""}" data-act="reptab" data-t="geral">Geral</button><button class="${ui.repTab === "proj" ? "on" : ""}" data-act="reptab" data-t="proj">Projeções</button></div>`;
  return tabs + (ui.repTab === "proj" ? vProj() : vGeral());
}

function projChart(rows) {
  const W = 360, H = 170, ph = H - 20, max = Math.max(1, ...rows.map(r => Math.max(r.a, r.b))), gw = W / rows.length, bw = gw * .62;
  return `<svg class="svgc" viewBox="0 0 ${W} ${H}"><line x1="0" x2="${W}" y1="${ph}" y2="${ph}" stroke="#e2e8f0"/>${rows.map((r, i) => {
    const x = i * gw + (gw - bw) / 2, ha = r.a / max * (ph - 8), hb = r.b / max * (ph - 8);
    return `<rect x="${x}" y="${ph - ha}" width="${bw}" height="${ha}" rx="4" fill="#34c759"/><rect x="${x}" y="${ph - hb}" width="${bw}" height="${hb}" rx="4" fill="#ff3b30"/><text x="${i * gw + gw / 2}" y="${H - 5}" font-size="9" text-anchor="middle" fill="#64748b">${r.l}</text>`;
  }).join("")}</svg>
  <div class="note" style="display:flex;gap:14px"><span><b style="color:#34c759">●</b> Receitas</span><span><b style="color:#ff3b30">●</b> Despesas</span></div>`;
}

function vProj() {
  const keys = [0, 1, 2, 3, 4, 5].map(n => shiftMonth(ui.month, n));
  const rows = keys.map(k => { const t = totals(inMonth(k).filter(isRecurring)); return { k, l: monthShort(+k.slice(0, 4), +k.slice(5) - 1), a: t.inc, b: t.exp }; });
  const inc = rows.reduce((a, r) => a + r.a, 0), exp = rows.reduce((a, r) => a + r.b, 0);
  const prev = accumulated(shiftMonth(ui.month, -1)), saldo = prev + inc - exp;
  return `<div class="card"><div class="lbl">📅 ${monthName(keys[0])} – ${monthName(keys[5])}</div>
    <div class="lbl" style="margin-top:10px">Saldo previsto</div><div class="big ${saldo < 0 ? "neg" : "pos"}">${brl(saldo)}</div>
    <div class="kpis"><div class="kpi b"><span class="lbl">Receitas projetadas</span><b>${brl(inc)}</b></div><div class="kpi b"><span class="lbl">Despesas projetadas</span><b>${brl(exp)}</b></div></div></div>
  <div class="card"><h3>Mês a mês</h3>${projChart(rows)}
    <div class="scroll"><table class="tbl"><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Saldo</th></tr>
    ${rows.map(r => `<tr><td>${monthName(r.k)}</td><td class="pos">${brl(r.a)}</td><td class="neg">${brl(r.b)}</td><td class="${r.a - r.b < 0 ? "neg" : "pos"}">${brl(r.a - r.b)}</td></tr>`).join("")}</table></div>
    <p class="note">ⓘ Dados baseados nos lançamentos <b>fixos</b> e <b>parcelados</b> já cadastrados (use "Repetição" ao lançar). Não inclui despesas variáveis. O saldo previsto parte do saldo acumulado até o mês anterior.</p></div>`;
}

function vGeral() {
  const y = ui.year, rows = [];
  for (let m = 0; m < 12; m++) { const k = y + "-" + String(m + 1).padStart(2, "0"), t = totals(inMonth(k)); rows.push({ k, l: monthShort(y, m), a: t.inc, b: t.exp, r: t.inc - t.exp, v: accumulated(k) }); }
  const all = S.tx.filter(t => t.date.startsWith(y + "-")), T = totals(all), res = T.inc - T.exp;
  const used = rows.filter(r => r.a || r.b);
  if (!all.length) return `<div class="empty">Sem lançamentos em ${y}.</div>`;
  const worst = used.reduce((a, b) => b.b > a.b ? b : a), best = used.reduce((a, b) => b.b < a.b ? b : a);
  const cats = byCategory(all, "exp"), biggest = all.filter(t => t.type === "exp").sort((a, b) => b.amount - a.amount)[0];
  const paid = [0, 1].map(i => all.reduce((a, t) => a + (t.type === "exp" ? share(t, i) : 0), 0));
  const hl = [
    ["Mês mais caro", worst.b ? `${monthLabel(worst.k)} · ${brl(worst.b)}` : "—"],
    ["Mês mais econômico", `${monthLabel(best.k)} · ${brl(best.b)}`],
    ["Categoria que mais pesa", cats[0] ? `${esc(cats[0].cat)} · ${brl(cats[0].v)} (${pct(cats[0].v / T.exp)})` : "—"],
    ["Maior despesa única", biggest ? `${esc(biggest.desc)} · ${brl(biggest.amount)}` : "—"],
    ["Quem gastou mais", `${esc(name(0))} ${brl(paid[0])} · ${esc(name(1))} ${brl(paid[1])}`]
  ].map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join("");
  return `
  <div class="grid two"><div>
    <div class="card hero"><h3>Totais de ${y}</h3>
      <div class="kpis"><div class="kpi g"><span class="lbl">Receitas</span><b class="pos">${brl(T.inc)}</b></div><div class="kpi r"><span class="lbl">Despesas</span><b class="neg">${brl(T.exp)}</b></div>
      <div class="kpi b"><span class="lbl">Resultado do ano</span><b class="${res < 0 ? "neg" : "pos"}">${brl(res)}</b></div>
      <div class="kpi a"><span class="lbl">Taxa de poupança</span><b>${T.inc ? pct(res / T.inc) : "—"}</b></div>
      <div class="kpi b"><span class="lbl">Gasto médio/mês</span><b>${brl(T.exp / used.length)}</b></div>
      <div class="kpi b"><span class="lbl">Receita média/mês</span><b>${brl(T.inc / used.length)}</b></div></div></div>
    <div class="card"><h3>Principais pontos</h3><div class="hl">${hl}</div></div>
    <div class="card"><h3>Receitas × Despesas por mês</h3>${barChart(rows)}</div>
    <div class="card"><h3>Evolução do saldo acumulado</h3>${lineChart(rows)}</div>
  </div><div>
    <div class="card"><h3>Despesas do ano por categoria</h3><div class="donutWrap">${donut(cats, brl(T.exp), "Despesas do ano")}${legend(cats, T.exp)}</div></div>
    <div class="card"><h3>Mês a mês</h3><div class="scroll"><table class="tbl"><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Resultado</th></tr>
      ${rows.map(r => `<tr data-act="gomonth" data-k="${r.k}"><td>${monthName(r.k)}</td><td class="pos">${brl(r.a)}</td><td class="neg">${brl(r.b)}</td><td class="${r.r < 0 ? "neg" : "pos"}">${brl(r.r)}</td></tr>`).join("")}</table></div></div>
  </div></div>`;
}

/* ---------- Categorias ---------- */
function vCats() {
  const ed = ui.catEdit >= 0 ? S.cats[ui.catEdit] : null;
  const list = S.cats.map((c, i) => `<div class="catrow2 ${c.off ? "off" : ""}">
      <span class="cico sm" style="background:${c.color}22">${c.icon || "🏷️"}</span>
      <div class="m"><b>${esc(c.name)}</b><small>${c.type === "inc" ? "Receita" : "Despesa"}</small></div>
      ${c.type === "exp" ? `<button class="ib ${isHouseCat(c.name) ? "" : "dim"}" data-act="cathouse" data-i="${i}" title="Despesa da casa (aparece na aba Casa)" aria-label="Despesa da casa">🏠</button>` : ""}
      <label class="sw" title="Ativar/desativar"><input type="checkbox" data-catoff="${i}" ${c.off ? "" : "checked"}><i></i></label>
      <button class="ib" data-act="editcat" data-i="${i}" aria-label="Editar">✏️</button>
      <button class="ib" data-act="delcat" data-i="${i}" aria-label="Excluir">🗑️</button></div>`).join("");
  return `<button class="btn ghost sm" data-act="view" data-v="settings">← Voltar</button>
  <div class="grid two" style="margin-top:12px">
   <div class="card"><h3>${ed ? "Editar categoria" : "Nova categoria"}</h3>
    <input id="catName" placeholder="Descrição da categoria" maxlength="30" value="${esc(ui.catName)}" autocomplete="off">
    <p class="lbl" style="margin:12px 0 6px">Ícone</p>
    <div class="icons">${ICONS.map(i => `<button type="button" class="ic ${i === ui.catIcon ? "on" : ""}" data-act="pickicon" data-i="${i}">${i}</button>`).join("")}</div>
    <div class="seg2" style="margin:12px 0"><button class="${ui.catType === "inc" ? "on" : ""}" data-act="cattype" data-t="inc">Receita</button><button class="${ui.catType === "exp" ? "on danger" : ""}" data-act="cattype" data-t="exp">Despesa</button></div>
    <div class="btnrow"><button class="btn" data-act="addcat">${ed ? "Salvar alterações" : "＋ Adicionar categoria"}</button>${ed ? `<button class="btn ghost" data-act="cancelcat">Cancelar</button>` : ""}</div></div>
   <div class="card"><h3>Minhas categorias</h3>${list}<p class="note">Categorias desativadas não aparecem ao criar lançamentos, mas os lançamentos antigos continuam intactos.</p></div>
  </div>`;
}
