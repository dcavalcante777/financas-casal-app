"use strict";
/* Poupança (dinheiro guardado) e reserva de emergência individual.
   - S.savings: "cofrinhos" (poupança, reserva de emergência, objetivo), de uma pessoa ou do casal
   - S.moves:   depósitos (+) e retiradas (−) de cada cofrinho; o saldo é a soma
   Guardar dinheiro aqui NÃO altera o saldo mensal do casal; é só o controle do que está guardado. */

const POT_KINDS = { emergency: ["🛟", "Reserva de emergência"], goal: ["🎯", "Objetivo"], free: ["💰", "Poupança livre"] };
const potBal = p => S.moves.filter(m => m.sav === p.id).reduce((a, m) => a + m.amount, 0);
const potShare = (p, i) => +p.who === i ? 1 : +p.who === 2 ? .5 : 0; // cofrinho do casal conta metade para cada um
const emMonths = () => +S.settings.emergencyMonths || 6;

// média mensal de despesas da pessoa (últimos 3 meses com despesas, até o mês selecionado)
function avgExpense(i) {
  let sum = 0, n = 0;
  for (let b = 0; b < 6 && n < 3; b++) {
    const k = shiftMonth(ui.month, -b), v = inMonth(k).reduce((a, t) => a + (t.type === "exp" ? share(t, i) : 0), 0);
    if (v > 0) { sum += v; n++; }
  }
  return n ? sum / n : 0;
}
function emergencyStats(i) {
  const pots = S.savings.filter(p => p.kind === "emergency" && potShare(p, i) > 0);
  const saved = pots.reduce((a, p) => a + potBal(p) * potShare(p, i), 0);
  const goalSum = pots.reduce((a, p) => a + (+p.goal || 0) * potShare(p, i), 0), avg = avgExpense(i);
  const target = goalSum || emMonths() * avg;
  return { saved, avg, target, byGoal: !!goalSum, pct: target ? Math.max(0, Math.min(1, saved / target)) : 0, months: avg ? saved / avg : 0, pots: pots.length };
}
const totalSaved = () => S.savings.reduce((a, p) => a + potBal(p), 0);

function vMetas() {
  const tabs = `<div class="seg2"><button class="${ui.goalTab === "save" ? "" : "on"}" data-act="goaltab" data-t="spend">Metas de gasto</button><button class="${ui.goalTab === "save" ? "on" : ""}" data-act="goaltab" data-t="save">💰 Poupança</button></div>`;
  return tabs + (ui.goalTab === "save" ? vSave() : vGoals());
}

function emergencyCard(i) {
  const e = emergencyStats(i), col = e.pct >= 1 ? "#16a34a" : e.pct >= .5 ? "#2563eb" : "#d97706";
  return `<div class="card"><h3 class="who">${avatar(i)} Reserva de emergência de ${esc(name(i))}</h3>
    <div class="big">${brl(e.saved)}</div>
    <div class="bar" style="margin-top:8px"><i style="width:${e.pct * 100}%;background:${col}"></i></div>
    ${e.target ? `<div class="gl"><small>Meta: ${brl(e.target)} ${e.byGoal ? "(definida nos cofrinhos)" : `(${emMonths()} meses de despesas)`}</small><small style="color:${toneText(col)};font-weight:700">${pct(e.pct)}</small></div>`
      : `<p class="note">Ainda sem meta: lance despesas deste mês ou defina uma meta no cofrinho para calcular.</p>`}
    <p class="note">${e.avg ? `Cobre cerca de <b>${e.months.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${e.months === 1 ? "mês" : "meses"}</b> das despesas de ${esc(name(i))} (média de ${brl(e.avg)}/mês).` : "Sem despesas recentes para calcular a cobertura."}
      ${e.pots ? "" : ` Crie um cofrinho do tipo <b>Reserva de emergência</b> para ${esc(name(i))}.`}</p></div>`;
}

function potCard(p) {
  const bal = potBal(p), kind = POT_KINDS[p.kind] || POT_KINDS.free, goal = +p.goal || 0, g = goal ? Math.max(0, Math.min(1, bal / goal)) : 0;
  const mv = ui.moveFor && ui.moveFor.id === p.id ? ui.moveFor : null;
  const hist = ui.potOpen[p.id] ? S.moves.filter(m => m.sav === p.id).sort((a, b) => b.date.localeCompare(a.date) || b.u - a.u).slice(0, 10) : [];
  return `<div class="card pot"><div class="brow" style="cursor:default;padding-top:0"><span class="cico sm" style="background:#dcfce7">${kind[0]}</span>
      <div class="m"><b>${esc(p.name)}</b><small>${kind[1]} · ${esc(name(p.who))}</small></div><div class="v" style="font-weight:800;font-size:16px">${brl(bal)}</div></div>
    ${goal ? `<div class="bar"><i style="width:${g * 100}%;background:#16a34a"></i></div><div class="gl"><small>Meta ${brl(goal)}${bal < goal ? ` · faltam ${brl(goal - bal)}` : " · atingida 🎉"}</small><small style="font-weight:700">${pct(g)}</small></div>` : ""}
    <div class="btnrow" style="margin-top:10px"><button class="btn sm" data-act="savmove" data-id="${p.id}" data-k="in">＋ Guardar</button><button class="btn ghost sm" data-act="savmove" data-id="${p.id}" data-k="out">− Retirar</button>
      <button class="btn ghost sm" data-act="savhist" data-id="${p.id}">${ui.potOpen[p.id] ? "Ocultar histórico" : "Histórico"}</button><button class="ib" data-act="savdel" data-id="${p.id}" aria-label="Excluir cofrinho">🗑️</button></div>
    ${mv ? `<div class="mvform"><b style="font-size:13px">${mv.k === "in" ? "Guardar dinheiro" : "Retirar dinheiro"}</b>
      <div class="row" style="margin-top:6px"><input id="moveAmt" type="number" min="0.01" step="0.01" placeholder="Valor (R$)" inputmode="decimal"><input id="moveDate" type="date" value="${todayStr}"></div>
      <input id="moveNote" placeholder="Observação (opcional)" maxlength="40" style="margin-top:8px" autocomplete="off">
      <div class="btnrow" style="margin-top:8px"><button class="btn" data-act="savmoveok" id="moveOk">Confirmar</button><button class="btn ghost" data-act="savmovecancel">Cancelar</button></div></div>` : ""}
    ${hist.length ? `<div style="margin-top:10px">${hist.map(m => `<div class="li"><div class="m"><b class="${m.amount < 0 ? "neg" : "pos"}">${m.amount < 0 ? "−" : "+"} ${brl(Math.abs(m.amount))}</b><small>${new Date(m.date + "T12:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}${m.note ? " · " + esc(m.note) : ""}</small></div><button class="ib" data-act="movedel" data-id="${m.id}" aria-label="Remover movimentação">✕</button></div>`).join("")}</div>` : (ui.potOpen[p.id] ? `<p class="note">Sem movimentações ainda.</p>` : "")}</div>`;
}

function vSave() {
  const who = [0, 1, 2].map(w => S.savings.filter(p => +p.who === w).reduce((a, p) => a + potBal(p), 0));
  const head = `<div class="card hero"><div class="lbl">Total guardado</div><div class="big pos">${brl(totalSaved())}</div>
    <div class="chips" style="margin-top:12px">${[0, 1, 2].map(w => `<div class="chip n"><b style="font-size:15px">${brl(who[w])}</b>${esc(name(w))}</div>`).join("")}</div>
    <label class="fld" style="margin:12px 0 0">Meta da reserva de emergência (meses de despesas)<input id="emMonths" type="number" min="1" max="36" step="1" value="${emMonths()}"></label></div>`;
  const form = `<div class="card"><h3>＋ Novo cofrinho</h3>
    <input id="potName" placeholder="Nome (ex.: Poupança, Reserva da Ana)" maxlength="40" autocomplete="off">
    <div class="row" style="margin-top:8px"><select id="potKind">${Object.entries(POT_KINDS).map(([k, v]) => `<option value="${k}">${v[0]} ${v[1]}</option>`).join("")}</select>
      <select id="potWho">${["2", "0", "1"].map(w => `<option value="${w}">${esc(name(w))}</option>`).join("")}</select></div>
    <div class="row" style="margin-top:8px"><input id="potGoal" type="number" min="0" step="0.01" placeholder="Meta (opcional)" inputmode="decimal"><input id="potInit" type="number" min="0" step="0.01" placeholder="Valor já guardado" inputmode="decimal"></div>
    <button class="btn" style="margin-top:8px" id="potAddBtn" data-act="savadd">＋ Criar cofrinho</button>
    <p class="note">Guardar dinheiro aqui não altera o saldo mensal do casal: é só o controle do que está guardado.</p></div>`;
  return head + `<div class="grid two">${emergencyCard(0)}${emergencyCard(1)}</div>`
    + (S.savings.length ? `<div class="grid two">${S.savings.map(potCard).join("")}</div>` : `<div class="card"><div class="empty">Nenhum cofrinho ainda. Crie o primeiro abaixo.</div></div>`) + form;
}
