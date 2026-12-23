"use strict";
/* Despesas da casa: contas que se repetem todo mês (luz, água, aluguel, internet…).
   - Cada conta (S.bills) tem nome, valor, dia de vencimento e um alarme próprio.
   - O lançamento de cada mês é criado automaticamente (id fixo por conta+mês, então
     dois aparelhos nunca duplicam) e pode ser marcado como pago. */

const BILL_DEFAULTS = [
  ["Aluguel", "🏠", 1, "Moradia"], ["Condomínio", "🏢", 5, "Moradia"], ["IPTU", "🧾", 10, "Moradia"],
  ["Luz", "💡", 10, "Contas (luz/água/internet)"], ["Água", "🚰", 12, "Contas (luz/água/internet)"],
  ["Gás", "🔥", 15, "Contas (luz/água/internet)"], ["Internet", "🌐", 20, "Contas (luz/água/internet)"]
];
const ALARMS = [[-1, "Sem alarme"], [0, "No dia"], [1, "1 dia antes"], [2, "2 dias antes"], [3, "3 dias antes"], [5, "5 dias antes"], [7, "7 dias antes"], [10, "10 dias antes"]];
const DEFAULT_ALARM = 3;

function isHouseCat(n) {
  const c = S.cats.find(x => x.name === n);
  if (c && c.house !== undefined) return !!c.house;
  return /moradia|contas/i.test(n);
}
const isHouseTx = t => t.type === "exp" && (!!t.bill || isHouseCat(t.cat));
const pad2 = n => String(n).padStart(2, "0");
const billDate = (k, day) => {
  const last = new Date(+k.slice(0, 4), +k.slice(5), 0).getDate();
  return k + "-" + pad2(Math.min(Math.max(1, +day || 1), last));
};
const billTxId = (b, k) => `b-${b.id}-${k}`;
const billMonthTx = (b, k) => S.tx.filter(t => t.bill === b.id && t.date.startsWith(k));
const defaultBillCat = () => S.cats.some(c => c.name === "Contas (luz/água/internet)") ? "Contas (luz/água/internet)" : (S.cats.find(c => c.type === "exp" && isHouseCat(c.name)) || {}).name || "";
const alarmOptions = sel => ALARMS.map(([v, l]) => `<option value="${v}" ${+sel === v ? "selected" : ""}>${l}</option>`).join("");

// Categoria da conta; se ela foi renomeada numa versão antiga do app, usa a do lançamento mais recente da conta.
function billCat(b) {
  const has = n => S.cats.some(c => c.name === n);
  if (has(b.cat)) return b.cat;
  const t = S.tx.filter(x => x.bill === b.id && has(x.cat)).sort((x, y) => y.date.localeCompare(x.date))[0];
  return t ? t.cat : b.cat || defaultBillCat();
}

// Cria o lançamento do mês para cada conta (só de hoje em diante; meses passados ficam como estão).
function ensureBillTx(months) {
  const cur = ym(today); let n = 0;
  S.bills.forEach(b => months.forEach(k => {
    if (k < cur || (b.from && k < b.from) || billMonthTx(b, k).length) return;
    const id = billTxId(b, k);
    if (S.dead[id]) return; // o usuário excluiu esse mês de propósito
    const t = { id, type: "exp", desc: b.name, amount: +b.amount || 0, date: billDate(k, b.day), cat: billCat(b), who: String(b.who ?? "2"), paid: false, bill: b.id, fixed: true };
    // Criado pelo app, não pela pessoa: leva a data da conta, e não a de agora, para nunca vencer
    // um pagamento, edição ou exclusão que o outro aparelho já tenha feito nesse mês.
    sig[id] = JSON.stringify(t);
    S.tx.push({ ...t, u: b.u || 1 });
    n++;
  }));
  if (n) save();
  return n;
}

const delta = (cur, prev) => {
  if (!cur || !prev) return "";
  const d = (cur - prev) / prev, up = d > 0.005, dn = d < -0.005;
  if (!up && !dn) return `<span class="dl">= igual ao mês anterior</span>`;
  return `<span class="dl ${up ? "up" : "dn"}">${up ? "▲" : "▼"} ${pct(Math.abs(d))} vs. mês anterior</span>`;
};

function vHouse() {
  const k = ui.month, prevK = shiftMonth(k, -1);
  const bills = [...S.bills].sort((a, b) => (+a.day || 0) - (+b.day || 0)).filter(b => !b.from || b.from <= k || ui.houseEdit);
  const houseTx = inMonth(k).filter(isHouseTx), prevHouse = inMonth(prevK).filter(isHouseTx);
  const total = houseTx.reduce((a, t) => a + t.amount, 0), prevTotal = prevHouse.reduce((a, t) => a + t.amount, 0);
  const paid = houseTx.filter(t => t.paid).reduce((a, t) => a + t.amount, 0);
  const others = houseTx.filter(t => !t.bill).sort((a, b) => b.date.localeCompare(a.date));

  const summary = `<div class="card hero"><div class="lbl">Total da casa em ${monthLabel(k)}</div><div class="big">${brl(total)}</div>
    ${delta(total, prevTotal)}
    <div class="kpis"><div class="kpi g"><span class="lbl">Já pago</span><b class="pos">${brl(paid)}</b></div><div class="kpi a"><span class="lbl">A pagar</span><b>${brl(total - paid)}</b></div></div></div>`;

  const addCard = `<div class="card"><h3>＋ Adicionar despesa da casa</h3>
    <input id="billName" placeholder="Nome da despesa (ex.: Luz)" maxlength="30" autocomplete="off">
    <div class="row" style="margin-top:8px">
      <label class="fld" style="margin:0">Valor (R$)<input id="billAmount" type="number" min="0" step="0.01" placeholder="0,00" inputmode="decimal"></label>
      <label class="fld" style="margin:0">Data de vencimento<input id="billDate" type="date" value="${todayStr}"></label></div>
    <label class="fld" style="margin:8px 0 0">🔔 Alarme<select id="billAlarm">${alarmOptions(DEFAULT_ALARM)}</select></label>
    <p class="note">É uma conta mensal: ela se repete todo mês, no mesmo dia do vencimento.</p>
    <button class="btn" id="billAddBtn" data-act="billadd">＋ Adicionar despesa</button></div>`;

  const seed = !S.bills.length ? `<div class="card"><h3>Contas padrão</h3><p class="note">Quer começar com as contas mais comuns (aluguel, condomínio, IPTU, luz, água, gás e internet)? Depois é só informar o valor de cada uma.</p><button class="btn ghost" data-act="houseseed">Adicionar contas padrão</button></div>` : "";

  const rows = bills.map(b => {
    const txs = billMonthTx(b, k), amt = txs.reduce((a, t) => a + t.amount, 0), prev = billSum(b.id, prevK);
    const due = billDate(k, b.day), allPaid = txs.length && txs.every(t => t.paid), late = txs.length && !allPaid && due < todayStr;
    if (ui.houseEdit) {
      return `<div class="brow edit"><span class="cico sm" style="background:#e0e7ff">${esc(b.icon || "🧾")}</span>
        <input data-bill="${b.id}" data-f="name" value="${esc(b.name)}" maxlength="30" aria-label="Nome">
        <input data-bill="${b.id}" data-f="amount" type="number" min="0" step="0.01" value="${b.amount || ""}" placeholder="Valor" aria-label="Valor">
        <input data-bill="${b.id}" data-f="day" type="number" min="1" max="31" value="${b.day || ""}" placeholder="Dia" aria-label="Dia do vencimento">
        <button class="ib" data-act="billdel" data-id="${b.id}" aria-label="Remover">✕</button></div>`;
    }
    const alarm = b.alarm === undefined ? DEFAULT_ALARM : b.alarm;
    const top = txs.length
      ? `<div class="btop" data-act="edit" data-id="${txs[0].id}"><span class="cico sm" style="background:#e0e7ff">${esc(b.icon || "🧾")}</span>
          <div class="m"><b>${esc(b.name)}</b><small>vence dia ${+b.day || "—"} ${delta(amt, prev)}</small></div>
          <div class="v">${amt ? brl(amt) : `<span class="dl">informe o valor</span>`}</div></div>`
      : `<div class="btop"><span class="cico sm" style="background:#e0e7ff">${esc(b.icon || "🧾")}</span>
          <div class="m"><b>${esc(b.name)}</b><small>vence dia ${+b.day || "—"}${b.amount ? ` · estimado ${brl(b.amount)}` : ""}</small></div>
          <button class="btn sm" data-act="billlaunch" data-id="${b.id}">Lançar</button></div>`;
    const ctl = `<div class="ctl">
        ${txs.length ? `<button class="paid ${allPaid ? "on" : late ? "late" : ""}" data-act="billpay" data-id="${b.id}">${allPaid ? "✓ Pago" : late ? "Marcar como pago · vencida" : "Marcar como pago"}</button>` : "<span></span>"}
        <label class="alarm" title="Alarme de vencimento">🔔<select data-bill="${b.id}" data-f="alarm" aria-label="Alarme">${alarmOptions(alarm)}</select></label></div>`;
    return `<div class="brow2 ${late ? "late" : ""}">${top}${ctl}</div>`;
  }).join("");

  const manage = ui.houseEdit ? `<p class="note">Edite nome, valor e dia do vencimento. Mudanças valem para os próximos meses ainda não pagos.</p>` : "";

  return summary + addCard + seed + (S.bills.length ? `<div class="card"><h3>Contas do mês <button class="btn ghost sm" style="float:right" data-act="houseedit">${ui.houseEdit ? "Concluir" : "Editar lista"}</button></h3>${manage}${rows}</div>` : "")
    + (ui.houseEdit ? "" : othersCard(others));
}

function othersCard(list) {
  if (!list.length) return "";
  return `<div class="card"><h3>Outras despesas da casa</h3>${list.map(t => `<div class="brow" data-act="edit" data-id="${t.id}">
    <span class="cico sm" style="background:${catOf(t.cat).color}22">${catOf(t.cat).icon || "🏷️"}</span>
    <div class="m"><b>${esc(t.desc)}</b><small>${esc(t.cat)} · ${new Date(t.date + "T12:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</small></div>
    <div class="r"><div class="v">${brl(t.amount)}</div><span class="st ${t.paid ? "ok" : "open"}">${t.paid ? "Pago" : "A pagar"}</span></div></div>`).join("")}
    <p class="note">Entram aqui as despesas das categorias marcadas com 🏠 (em Ajustes → Gerenciar categorias).</p></div>`;
}
const billSum = (id, k) => inMonth(k).filter(t => t.bill === id).reduce((a, t) => a + t.amount, 0);
