/* Card individual de cada pessoa: quanto aplicou, quanto pagou e o saldo de quem aplicou */
const fmtD = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "";

// Aplicou = saldo inicial + receitas até o mês. Pagou/saiu = despesas até o mês (Casal divide 50/50).
// A soma dos dois saldos é igual ao "Saldo acumulado" combinado.
function personStats(i, k) {
  const upto = S.tx.filter(t => t.date.slice(0, 7) <= k), mon = S.tx.filter(t => t.date.startsWith(k));
  const s = (arr, type, f = () => true) => arr.filter(t => t.type === type && f(t)).reduce((a, t) => a + share(t, i), 0);
  const ini = initials()[i] || 0;
  const aplicou = ini + s(upto, "inc"), saiu = s(upto, "exp"), pagoTot = s(upto, "exp", t => t.paid);
  return {
    ini, aplicou, saiu, saldo: aplicou - saiu, pagoTot, aberto: saiu - pagoTot,
    aplMes: s(mon, "inc"), pagoMes: s(mon, "exp", t => t.paid), abertoMes: s(mon, "exp", t => !t.paid),
    inc: mon.filter(t => t.type === "inc" && share(t, i) > 0).sort((a, b) => a.date.localeCompare(b.date)),
    exp: mon.filter(t => t.type === "exp" && share(t, i) > 0).sort((a, b) => a.date.localeCompare(b.date))
  };
}

function balancesCard() {
  const rows = [0, 1].map(i => {
    const p = personStats(i, ui.month);
    return `<button class="prowbtn" data-act="person" data-i="${i}">${avatar(i)}<span class="pn"><b>${esc(name(i))}</b>
      <small>Aplicou ${brl(p.aplicou)} · Pagou ${brl(p.pagoTot)}</small></span>
      <b class="${p.saldo < 0 ? "neg" : "pos"}">${brl(p.saldo)}</b></button>`;
  }).join("");
  return `<div class="pbal"><div class="lbl" style="margin:12px 0 4px">Saldo de cada um (toque para ver detalhes)</div>${rows}</div>`;
}

function personHeader() {
  const el = $("#whoBtns"); if (!el) return;
  el.innerHTML = ui.view === "dash" ? [0, 1].map(i => `<button class="whoBtn" data-act="person" data-i="${i}" aria-label="Ver ${esc(name(i))}">${avatar(i)}</button>`).join("") : "";
}

function personBody(i) {
  const p = personStats(i, ui.month), other = name(1 - i);
  const row = (t, right, sub) => `<div class="line"><span>${esc(t.desc)}${+t.who === 2 ? ` <small class="note">(½ do casal)</small>` : ""}<br><small class="note">${sub}</small></span><b>${right}</b></div>`;
  const incs = p.inc.map(t => row(t, brl(share(t, i)), `Aplicou em ${fmtD(t.date)}`)).join("") || `<p class="note">Nenhuma receita neste mês.</p>`;
  const paid = p.exp.filter(t => t.paid).map(t => row(t, "−" + brl(share(t, i)), `Pago em ${fmtD(t.paidAt || t.date)}`)).join("") || `<p class="note">Nenhum pagamento neste mês.</p>`;
  const open = p.exp.filter(t => !t.paid).map(t => row(t, brl(share(t, i)), `Vence em ${fmtD(t.date)}`)).join("");
  return `<div class="phead">${avatar(i, "lg")}<div><h3 style="margin:0">${esc(name(i))}</h3><span class="note">${monthLabel(ui.month)}</span></div></div>
    <div class="lbl">Saldo de ${esc(name(i))} até aqui</div><div class="big ${p.saldo < 0 ? "neg" : "pos"}">${brl(p.saldo)}</div>
    <div class="kpis"><div class="kpi g"><span class="lbl">Aplicou (total)</span><b class="pos">${brl(p.aplicou)}</b></div><div class="kpi r"><span class="lbl">Pagou (total)</span><b class="neg">${brl(p.pagoTot)}</b></div></div>
    <div class="line"><span>Saldo inicial</span><b>${brl(p.ini)}</b></div>
    <div class="line"><span>Aplicou no mês</span><b class="pos">${brl(p.aplMes)}</b></div>
    <div class="line"><span>Pagou no mês</span><b class="neg">${brl(p.pagoMes)}</b></div>
    <div class="line"><span>A pagar (total)</span><b>${brl(p.aberto)}</b></div>
    <h4>Aplicações no mês</h4>${incs}
    <h4>Pagamentos no mês</h4>${paid}
    ${open ? `<h4>A pagar neste mês</h4>${open}` : ""}
    <p class="note" style="margin-top:10px">Cada pagamento sai do saldo de quem aplicou. Despesas do casal saem metade do saldo de cada um (${esc(name(i))} e ${esc(other)}).</p>`;
}

let personOpen = null;
function showPerson(i) {
  let d = $("#pdlg");
  if (!d) {
    d = document.createElement("dialog"); d.id = "pdlg";
    d.innerHTML = `<div class="pbox"><div id="pbody"></div><div class="btnrow"><button class="btn ghost" data-act="pclose">Fechar</button></div></div>`;
    d.addEventListener("close", () => { personOpen = null; });
    d.addEventListener("click", e => { if (e.target === d) d.close(); });
    document.body.appendChild(d);
  }
  personOpen = i; $("#pbody").innerHTML = personBody(i);
  if (!d.open) d.showModal();
}
function refreshPerson() {
  personHeader();
  if (personOpen !== null && $("#pdlg") && $("#pdlg").open) $("#pbody").innerHTML = personBody(personOpen);
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]"); if (!el) return;
  if (el.dataset.act === "person") showPerson(+el.dataset.i);
  else if (el.dataset.act === "pclose") $("#pdlg").close();
});
