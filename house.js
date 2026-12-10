"use strict";
/* Despesas da casa: luz, água, aluguel, internet etc.
   - "contas fixas" (S.bills) são modelos; cada mês você lança a conta a partir do modelo
   - despesas em categorias marcadas com 🏠 também entram no total da casa */

const BILL_DEFAULTS = [
  ["Aluguel", "🏠", 1, "Moradia"], ["Condomínio", "🏢", 5, "Moradia"], ["IPTU", "🧾", 10, "Moradia"],
  ["Luz", "💡", 10, "Contas (luz/água/internet)"], ["Água", "🚰", 12, "Contas (luz/água/internet)"],
  ["Gás", "🔥", 15, "Contas (luz/água/internet)"], ["Internet", "🌐", 20, "Contas (luz/água/internet)"]
];

function isHouseCat(n) {
  const c = S.cats.find(x => x.name === n);
  if (c && c.house !== undefined) return !!c.house;
  return /moradia|contas/i.test(n);
}
const isHouseTx = t => t.type === "exp" && (!!t.bill || isHouseCat(t.cat));
const billSum = (id, k) => inMonth(k).filter(t => t.bill === id).reduce((a, t) => a + t.amount, 0);
const delta = (cur, prev) => {
  if (!cur || !prev) return "";
  const d = (cur - prev) / prev, up = d > 0.005, dn = d < -0.005;
  if (!up && !dn) return `<span class="dl">= igual ao mês anterior</span>`;
  return `<span class="dl ${up ? "up" : "dn"}">${up ? "▲" : "▼"} ${pct(Math.abs(d))} vs. mês anterior</span>`;
};
const pad2 = n => String(n).padStart(2, "0");
const billDate = (k, day) => {
  const last = new Date(+k.slice(0, 4), +k.slice(5), 0).getDate();
  return k + "-" + pad2(Math.min(Math.max(1, +day || 1), last));
};

function vHouse() {
  const k = ui.month, prevK = shiftMonth(k, -1);
  const bills = [...S.bills].sort((a, b) => (+a.day || 0) - (+b.day || 0));
  const houseTx = inMonth(k).filter(isHouseTx), prevHouse = inMonth(prevK).filter(isHouseTx);
  const total = houseTx.reduce((a, t) => a + t.amount, 0), prevTotal = prevHouse.reduce((a, t) => a + t.amount, 0);
  const paid = houseTx.filter(t => t.paid).reduce((a, t) => a + t.amount, 0);
  const others = houseTx.filter(t => !t.bill).sort((a, b) => b.date.localeCompare(a.date));

  const summary = `<div class="card hero"><div class="lbl">Total da casa em ${monthLabel(k)}</div><div class="big">${brl(total)}</div>
    ${delta(total, prevTotal)}
    <div class="kpis"><div class="kpi g"><span class="lbl">Já pago</span><b class="pos">${brl(paid)}</b></div><div class="kpi a"><span class="lbl">A pagar</span><b>${brl(total - paid)}</b></div></div></div>`;

  if (!bills.length && !ui.houseEdit) {
    return summary + `<div class="card"><h3>Contas fixas da casa</h3>
      <p class="note">Cadastre as contas que se repetem todo mês (aluguel, luz, água, internet…). Depois, a cada mês, é só tocar em <b>Lançar</b> para registrar o valor e acompanhar o que já foi pago.</p>
      <div class="btnrow"><button class="btn" data-act="houseseed">Adicionar contas padrão</button><button class="btn ghost" data-act="houseedit">Cadastrar manualmente</button></div></div>`
      + othersCard(others);
  }

  const rows = bills.map(b => {
    const txs = inMonth(k).filter(t => t.bill === b.id), amt = txs.reduce((a, t) => a + t.amount, 0), prev = billSum(b.id, prevK);
    const due = billDate(k, b.day), late = txs.length && !txs.every(t => t.paid) && due < todayStr;
    if (ui.houseEdit) {
      return `<div class="brow edit"><span class="cico sm" style="background:#e0e7ff">${esc(b.icon || "🧾")}</span>
        <input data-bill="${b.id}" data-f="name" value="${esc(b.name)}" maxlength="30" aria-label="Nome">
        <input data-bill="${b.id}" data-f="amount" type="number" min="0" step="0.01" value="${b.amount || ""}" placeholder="Valor" aria-label="Valor estimado">
        <input data-bill="${b.id}" data-f="day" type="number" min="1" max="31" value="${b.day || ""}" placeholder="Dia" aria-label="Dia do vencimento">
        <button class="ib" data-act="billdel" data-id="${b.id}" aria-label="Remover">✕</button></div>`;
    }
    const status = !txs.length ? `<button class="btn sm" data-act="billlaunch" data-id="${b.id}">Lançar</button>`
      : `<button class="st ${txs.every(t => t.paid) ? "ok" : late ? "late" : "open"}" data-act="billpay" data-id="${b.id}" title="Tocar para alternar">${txs.every(t => t.paid) ? "Pago" : late ? "Vencida" : "A pagar"}</button>`;
    return `<div class="brow ${txs.length ? "" : "pending"}" ${txs.length ? `data-act="edit" data-id="${txs[0].id}"` : ""}>
      <span class="cico sm" style="background:#e0e7ff">${esc(b.icon || "🧾")}</span>
      <div class="m"><b>${esc(b.name)}</b><small>vence dia ${+b.day || "—"}${txs.length ? "" : (b.amount ? ` · estimado ${brl(b.amount)}` : "")}${txs.length ? " · " + delta(amt, prev) : ""}</small></div>
      <div class="r">${txs.length ? `<div class="v">${brl(amt)}</div>` : ""}${status}</div></div>`;
  }).join("");

  const manage = ui.houseEdit ? `<div class="row3b"><input id="billName" placeholder="Nova conta (ex.: Seguro)" maxlength="30" autocomplete="off">
      <input id="billAmount" type="number" min="0" step="0.01" placeholder="Valor" inputmode="decimal"><input id="billDay" type="number" min="1" max="31" placeholder="Dia" inputmode="numeric"></div>
      <button class="btn" style="margin-top:8px" data-act="billadd">＋ Adicionar conta</button>` : "";

  return summary + `<div class="card"><h3>Contas fixas da casa <button class="btn ghost sm" style="float:right" data-act="houseedit">${ui.houseEdit ? "Concluir" : "Editar lista"}</button></h3>
    ${ui.houseEdit ? `<p class="note">Nome, valor estimado e dia de vencimento. Esses dados servem de modelo para o lançamento de cada mês.</p>` : ""}
    ${rows}${manage}</div>` + (ui.houseEdit ? "" : othersCard(others));
}

function othersCard(list) {
  if (!list.length) return "";
  return `<div class="card"><h3>Outras despesas da casa</h3>${list.map(t => `<div class="brow" data-act="edit" data-id="${t.id}">
    <span class="cico sm" style="background:${catOf(t.cat).color}22">${catOf(t.cat).icon || "🏷️"}</span>
    <div class="m"><b>${esc(t.desc)}</b><small>${esc(t.cat)} · ${new Date(t.date + "T12:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</small></div>
    <div class="r"><div class="v">${brl(t.amount)}</div><span class="st ${t.paid ? "ok" : "open"}">${t.paid ? "Pago" : "A pagar"}</span></div></div>`).join("")}
    <p class="note">Entram aqui as despesas das categorias marcadas com 🏠 (em Ajustes → Gerenciar categorias).</p></div>`;
}
