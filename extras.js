"use strict";
/* Listas (mercado e desejos), métrica de reserva e alertas de vencimento.
   Carregado antes do app.js; usa os helpers dele apenas em tempo de execução. */

/* ---------- configurações com valores padrão ---------- */
const cfg = () => {
  const s = S.settings;
  const days = String(s.alertDays ?? "7,3,1,0").split(",").map(x => parseInt(x, 10)).filter(n => n >= 0 && n <= 60);
  return {
    reserveGoal: +s.reserveGoal || 0,
    saveRate: s.saveRate === undefined ? 20 : +s.saveRate,
    alertsOn: s.alertsOn !== false,
    alertDays: days.length ? [...new Set(days)].sort((a, b) => b - a) : [0],
    notify: localStorage.getItem("financas-notify") === "1" // por aparelho
  };
};

/* ---------- reserva: quanto o casal está economizando ---------- */
function reserveStats(k) {
  const y = +k.slice(0, 4), m = +k.slice(5);
  const resOf = key => { const t = totals(inMonth(key)); return { inc: t.inc, exp: t.exp, res: t.inc - t.exp }; };
  const cur = resOf(k);
  const months = [];
  for (let i = 1; i <= m; i++) months.push(resOf(y + "-" + String(i).padStart(2, "0")));
  const ytd = months.reduce((a, x) => a + x.res, 0);
  const used = months.filter(x => x.inc || x.exp);
  const avg = used.length ? ytd / used.length : 0;
  const incYtd = months.reduce((a, x) => a + x.inc, 0);
  return { cur, rate: cur.inc ? cur.res / cur.inc : 0, ytd, avg, rateYtd: incYtd ? ytd / incYtd : 0, acc: accumulated(k) };
}

function reserveCard(k) {
  const c = cfg(), r = reserveStats(k);
  const goalPct = c.reserveGoal ? Math.max(0, Math.min(1, r.acc / c.reserveGoal)) : 0;
  const rateTarget = c.saveRate / 100, ratePct = rateTarget ? Math.max(0, Math.min(1, r.rate / rateTarget)) : 0;
  let eta = "";
  if (c.reserveGoal) {
    if (r.acc >= c.reserveGoal) eta = "🎉 Meta de reserva atingida!";
    else if (r.avg > 0) {
      const n = Math.ceil((c.reserveGoal - r.acc) / r.avg), d = new Date(today.getFullYear(), today.getMonth() + n, 1);
      eta = `No ritmo atual (${brl(r.avg)}/mês), a meta chega em ~${n} ${n === 1 ? "mês" : "meses"} (${d.toLocaleDateString("pt-BR", { month: "short", year: "numeric" })}).`;
    } else eta = "Sem economia média positiva ainda — o prazo da meta não pode ser estimado.";
  }
  const col = r.cur.res < 0 ? "neg" : "pos";
  return `<div class="card"><h3>💰 Reserva e economia</h3>
    <div class="kpis">
      <div class="kpi ${r.cur.res < 0 ? "r" : "g"}"><span class="lbl">Economizado no mês</span><b class="${col}">${brl(r.cur.res)}</b></div>
      <div class="kpi b"><span class="lbl">Taxa de poupança</span><b>${r.cur.inc ? pct(r.rate) : "—"}</b></div>
      <div class="kpi b"><span class="lbl">Economizado no ano</span><b class="${r.ytd < 0 ? "neg" : "pos"}">${brl(r.ytd)}</b></div>
      <div class="kpi a"><span class="lbl">Média mensal</span><b>${brl(r.avg)}</b></div></div>
    <div class="line" style="margin-top:10px"><span>Poupança do mês vs. meta de ${c.saveRate}% da renda</span><b>${rateTarget ? pct(ratePct) : "—"}</b></div>
    <div class="bar"><i style="width:${ratePct * 100}%;background:${r.rate >= rateTarget ? "#16a34a" : "#d97706"}"></i></div>
    <div class="line" style="margin-top:10px"><span>Reserva acumulada${c.reserveGoal ? ` · meta ${brl(c.reserveGoal)}` : ""}</span><b>${brl(r.acc)}</b></div>
    ${c.reserveGoal ? `<div class="bar"><i style="width:${goalPct * 100}%;background:#2563eb"></i></div><p class="note">${pct(goalPct)} da meta. ${eta}</p>`
      : `<p class="note">Defina uma meta de reserva em Ajustes para acompanhar o progresso.</p>`}
    <div class="line" style="margin-top:6px"><span>💰 Guardado em poupanças</span><b>${brl(totalSaved())}</b></div>
    <button class="btn ghost sm" style="margin-top:6px" data-act="gosave">Ver poupança e reservas de emergência</button></div>`;
}

/* ---------- alertas de vencimento ---------- */
const daysBetween = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
// Janela de alerta de uma conta: o alarme da própria conta da casa (se tiver) ou o padrão global.
// Retorna null quando a conta está "sem alarme".
function alertWindow(t, c) {
  const b = t.bill && S.bills.find(x => x.id === t.bill);
  if (b && b.alarm !== undefined && b.alarm !== null) return b.alarm < 0 ? null : b.alarm;
  return Math.max(...c.alertDays);
}
function dueAlerts() {
  const c = cfg(); if (!c.alertsOn) return [];
  return S.tx.filter(t => t.type === "exp" && !t.paid)
    .map(t => ({ t, d: daysBetween(todayStr, t.date), w: alertWindow(t, c) }))
    .filter(x => x.w !== null && x.d <= x.w && x.d >= -90)
    .sort((a, b) => a.d - b.d);
}
const dueLabel = d => d < 0 ? `venceu há ${-d} ${d === -1 ? "dia" : "dias"}` : d === 0 ? "vence hoje" : d === 1 ? "vence amanhã" : `vence em ${d} dias`;

function alertBanner() {
  const list = dueAlerts();
  if (!list.length) return "";
  const total = list.reduce((a, x) => a + x.t.amount, 0);
  return `<div class="card alertcard"><h3>⏰ Próximos vencimentos <span class="lbl" style="float:right">${brl(total)}</span></h3>
    ${list.slice(0, 6).map(({ t, d }) => `<div class="arow ${d < 0 ? "late" : d <= 1 ? "soon" : ""}" data-act="edit" data-id="${t.id}">
      <div class="m"><b>${esc(t.desc)}</b><small>${dueLabel(d)} · ${new Date(t.date + "T12:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</small></div>
      <b>${brl(t.amount)}</b><button class="btn sm" data-act="toggle" data-id="${t.id}">Paguei</button></div>`).join("")}
    ${list.length > 6 ? `<p class="note">+ ${list.length - 6} outras contas. Veja no Extrato.</p>` : ""}</div>`;
}

function updateBell() {
  const b = document.getElementById("bellN"); if (!b) return;
  const n = dueAlerts().length;
  b.textContent = n; b.hidden = !n;
}

/* notificações do aparelho (funcionam com o app aberto ou instalado em segundo plano) */
function runNotifications() {
  const c = cfg();
  if (!c.notify || !c.alertsOn || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem("financas-notified")) || {}; } catch (e) {}
  if (seen.day !== todayStr) seen = { day: todayStr, keys: {} };
  dueAlerts().forEach(({ t, d, w }) => {
    const own = t.bill && S.bills.some(x => x.id === t.bill && x.alarm !== undefined && x.alarm !== null); // alarme próprio da conta
    const fire = d < 0 || (own ? (d === w || d === 0) : c.alertDays.includes(d));
    if (!fire || seen.keys[t.id]) return;
    seen.keys[t.id] = 1;
    const title = `Conta ${dueLabel(d)}`, opts = { body: `${t.desc} · ${brl(t.amount)}`, icon: "icon.svg", tag: t.id };
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(title, opts)).catch(() => new Notification(title, opts));
    else new Notification(title, opts);
  });
  localStorage.setItem("financas-notified", JSON.stringify(seen));
}

/* ---------- listas ---------- */
const PRIO = { 1: ["Alta", "var(--red)"], 2: ["Média", "var(--amber)"], 3: ["Baixa", "var(--mut)"] };
const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";

function vLists() {
  const tabs = `<div class="seg2"><button class="${ui.listTab === "shop" ? "on" : ""}" data-act="listtab" data-t="shop">🛒 Mercado</button><button class="${ui.listTab === "wish" ? "on" : ""}" data-act="listtab" data-t="wish">🎁 Desejos</button></div>`;
  return tabs + (ui.listTab==="shop" ? vShop() : vWish()) + `<button class="btn ghost" style="width:100%;margin-bottom:12px" data-act="listpdf">⬇ Baixar lista (PDF)</button>`;
}

// Ordem em que os itens aparecem (e são numerados), na tela e no PDF.
const aisles = {
  "Frutas e verduras": "banana maca uva pera manga melao melancia limao laranja abacaxi abacate morango mamao kiwi tomate alface couve cenoura batata cebola alho abobrinha abobora brocolis espinafre pepino pimentao rucula repolho beterraba verduras frutas legumes cheiro-verde",
  "Padaria": "pao paes bisnaga torrada bolo croissant",
  "Laticínios": "leite queijo mussarela mucarela iogurte yogurt manteiga requeijao nata coalhada ricota margarina ",
  "Carnes e ovos": "carne frango peixe file bife linguica salmao tilapia ovo ovos picanha patinho alcatra bacon peito de frango",
  "Mercearia": "arroz feijao macarrao azeite oleo acucar sal farinha cafe aveia molho extrato milho biscoito bolacha chocolate granola tapioca atum sardinha tempero condensado coco",
  "Bebidas": "agua suco refrigerante cerveja vinho cha coca guarana",
  "Congelados": "sorvete lasanha pizza nuggets hamburguer congelados",
  "Limpeza e higiene": "sabao sabonete detergente desinfetante amaciante shampoo xampu condicionador desodorante esponja absorvente fralda papel escova alcool multiuso limpador ",
  "Pets": "racao petisco areia",
  "Outros": ""
};
function guessSector(name) {
  const key = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
  if (/^agua sanitaria/.test(key)) return "Limpeza e higiene";
  if (/^leite (de coco|condensado)/.test(key)) return "Mercearia";
  if (/^creme de leite/.test(key)) return "Laticínios";
  if (/^(saco de lixo|fio dental|pasta de dente|creme dental|escova dental)/.test(key)) return "Limpeza e higiene";
  const first = key.split(/\s/)[0];
  return Object.keys(aisles).find(k => aisles[k].split(" ").some(w => w && w.length>1 && (first===w || first===w+"s"))) || "Outros";
}
const sectorOf = i => i.sector || guessSector(i.name);
const sectors = () => [...new Set([...Object.keys(aisles).slice(0,-1), ...S.shop.map(sectorOf).filter(k=>k!=="Outros"), "Outros"])];
function sectorInput(id, current="") {
  return `<select id="${id}" aria-label="Setor do mercado"><option value="">Automático pelo nome</option>${sectors().map(k=>`<option ${k===current?"selected":""}>${esc(k)}</option>`).join("")}<option value="">+ Criar bloco…</option></select>
  <input id="${id}New" maxlength="30" placeholder="Nome do bloco" aria-label="Nome do bloco" hidden>`;
}
document.addEventListener("change", e=>{
  const s=e.target;
  if (!["sector","editSector"].includes(s.id)) return;
  const field=$("#"+s.id+"New");
  field.hidden=s.selectedIndex!==s.options.length-1;
  if (!field.hidden) field.focus();
});
function readSector(id) {
  const field=$("#"+id+"New");
  if(field.hidden) return $("#"+id).value;
  const value=field.value.trim();
  if(!value){field.focus();return null}
  return sectors().find(k=>k.toLowerCase()===value.toLowerCase()) || value;
}
const folded = new Set();
function grouped(items,row){
  const groups=new Map();
  for(const item of items){
    const key=sectorOf(item);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(item);
  }
  return [...groups].map(([key,all])=>{
    const pending=all.filter(i=>!i.done);
    if(ui.onlyPending && !pending.length) return "";
    const shown=ui.onlyPending?pending:all;
    return `<details class="card aisle" data-sector="${esc(key)}" ${folded.has(key)?"":"open"}>
      <summary>${esc(key)} <span>${all.length-pending.length}/${all.length}</span></summary>
      ${shown.map(row).join("")}</details>`;
  }).join("");
}
document.addEventListener("toggle",e=>{
  const d=e.target;
  if(d.isConnected && d.matches("details.addshop")) ui.adding=d.open;
  if(d.isConnected && d.matches("details.aisle")) folded[d.open?"delete":"add"](d.dataset.sector);
},true);
const shopItems = () => {
  const order=sectors();
  return [...S.shop].sort((a,b)=>order.indexOf(sectorOf(a))-order.indexOf(sectorOf(b)) || a.name.localeCompare(b.name,"pt-BR"));
};

const wishItems = () => [...S.wishes].sort((a, b) => (a.done - b.done) || ((a.prio || 2) - (b.prio || 2)) || ((a.price || 0) - (b.price || 0)));
const editBtns = `<div class="btnrow" style="margin-top:8px"><button class="btn" data-act="listsave" id="editOk">Salvar</button><button class="btn ghost" data-act="listcancel">Cancelar</button></div>`;
const itemBtns = id => `<button class="ib" data-act="listedit" data-id="${id}" aria-label="Editar">✏️</button>`;

function vShop() {
  const items = shopItems(), num = new Map(items.map((i, n) => [i.id, n + 1]));
  const open = items.filter(i => !i.done), done = items.filter(i => i.done);
  const est = it => (+it.price || 0) * (+it.qty || 1);
  const totalOpen = open.reduce((a, i) => a + est(i), 0), totalDone = done.reduce((a, i) => a + est(i), 0);
  const row = i => ui.listEdit === i.id ? `<div class="mvform"><b style="font-size:13px">Editar item ${num.get(i.id)}</b>
      <label class="fld" style="margin:6px 0 0">Item<input id="eName" value="${esc(i.name)}" maxlength="40" autocomplete="off"></label>
      <div class="row" style="margin-top:8px"><label class="fld" style="margin:0">Quantidade<input id="eQty" type="number" min="1" value="${+i.qty || 1}" inputmode="numeric"></label>
        <label class="fld" style="margin:0">Valor un. (R$)<input id="ePrice" type="number" min="0" step="0.01" value="${+i.price || ""}" inputmode="decimal"></label></div>${sectorInput("editSector",i.sector)}${editBtns}</div>`
    : `<div class="li ${i.done ? "done" : ""}"><span class="num">${num.get(i.id)}.</span>
      <input type="checkbox" class="tg" aria-label="${esc(i.name)}" data-act="shoptoggle" data-id="${i.id}" ${i.done ? "checked" : ""}>
      <div class="m"><b>${esc(i.name)}${+i.qty > 1 ? ` <small>× ${+i.qty}</small>` : ""}</b>${+i.price ? `<small>${brl(est(i))}</small>` : ""}</div>
      ${itemBtns(i.id)}<button class="ib" data-act="shopdel" data-id="${i.id}" aria-label="Remover">✕</button></div>`;
  return `<details class="card addshop" ${ui.adding || !items.length?"open":""}><summary>Adicionar item</summary>
      <div class="row3"><input id="shopName" placeholder="Produto" maxlength="40" autocomplete="off"><input id="shopQty" type="number" min="1" placeholder="Qtd" inputmode="numeric"><input id="shopPrice" type="number" min="0" step="0.01" placeholder="R$ un." inputmode="decimal"></div>
      ${sectorInput("sector")}<button class="btn" style="margin-top:8px" data-act="shopadd" id="shopAddBtn">＋ Adicionar</button></details>
    <div class="card basket"><b>Faltam ${open.length} de ${items.length}</b>
    <button data-act="pending" aria-pressed="${!!ui.onlyPending}">${ui.onlyPending?"Mostrar todos":"Só pendentes"}</button>
    <progress max="${items.length||1}" value="${done.length}"></progress>
    <small>Estimativa ${brl(totalOpen+totalDone)} · Carrinho ${brl(totalDone)}</small></div>
    ${items.length ? grouped(items,row) || '<div class="card">Tudo no carrinho!</div>' : '<div class="card">Adicione o primeiro item acima.</div>'}
    ${done.length ? `<div class="card"><h3>No carrinho · ${done.length}</h3>
      <div class="btnrow" style="margin-top:10px"><button class="btn" data-act="shopbuy">Lançar compra${totalDone ? ` (${brl(totalDone)})` : ""}</button><button class="btn ghost" data-act="shopclear">Limpar comprados</button></div></div>` : ""}`;
}

function vWish() {
  const items = wishItems(), num = new Map(items.map((i, n) => [i.id, n + 1]));
  const open = items.filter(i => !i.done), done = items.filter(i => i.done);
  const total = open.reduce((a, i) => a + (+i.price || 0), 0), reserve = reserveStats(ui.month).acc;
  const row = i => {
    const url = safeUrl(i.link), p = PRIO[i.prio || 2];
    if (ui.listEdit === i.id) return `<div class="mvform"><b style="font-size:13px">Editar desejo ${num.get(i.id)}</b>
      <label class="fld" style="margin:6px 0 0">Desejo<input id="eName" value="${esc(i.name)}" maxlength="60" autocomplete="off"></label>
      <div class="row" style="margin-top:8px"><label class="fld" style="margin:0">Valor (R$)<input id="ePrice" type="number" min="0" step="0.01" value="${+i.price || ""}" inputmode="decimal"></label>
        <label class="fld" style="margin:0">Prioridade<select id="ePrio">${Object.entries(PRIO).map(([v, x]) => `<option value="${v}" ${+v === (i.prio || 2) ? "selected" : ""}>${x[0]}</option>`).join("")}</select></label></div>
      <div class="row" style="margin-top:8px"><label class="fld" style="margin:0">Quem<select id="eWho">${["2", "0", "1"].map(w => `<option value="${w}" ${w === String(i.who ?? "2") ? "selected" : ""}>${esc(name(w))}</option>`).join("")}</select></label>
        <label class="fld" style="margin:0">Link<input id="eLink" value="${esc(i.link || "")}" placeholder="Opcional" autocomplete="off"></label></div>${editBtns}</div>`;
    return `<div class="li wish ${i.done ? "done" : ""}"><span class="num">${num.get(i.id)}.</span>
      ${avatar(i.who ?? "2")}
      <div class="m"><b>${esc(i.name)}</b><small><span style="color:${p[1]};font-weight:700">${p[0]}</span>${+i.price ? ` · ${brl(i.price)}` : ""}${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">link</a>` : ""}</small></div>
      ${i.done ? `<button class="ib" data-act="wishtoggle" data-id="${i.id}" title="Desfazer">↩</button>` : `<button class="btn sm" data-act="wishbuy" data-id="${i.id}">Comprei</button>`}
      ${itemBtns(i.id)}<button class="ib" data-act="wishdel" data-id="${i.id}" aria-label="Remover">✕</button></div>`;
  };
  return `<div class="card"><h3>Novo desejo</h3>
      <input id="wishName" placeholder="O que vocês querem comprar?" maxlength="60" autocomplete="off">
      <div class="row" style="margin-top:8px"><input id="wishPrice" type="number" min="0" step="0.01" placeholder="Valor estimado (R$)" inputmode="decimal">
        <select id="wishPrio"><option value="1">Prioridade alta</option><option value="2" selected>Prioridade média</option><option value="3">Prioridade baixa</option></select></div>
      <div class="row" style="margin-top:8px"><select id="wishWho">${["2", "0", "1"].map(w => `<option value="${w}">${esc(name(w))}</option>`).join("")}</select>
        <input id="wishLink" placeholder="Link (opcional)" autocomplete="off"></div>
      <button class="btn" style="margin-top:8px" data-act="wishadd" id="wishAddBtn">＋ Adicionar à lista</button></div>
    ${open.length ? `<div class="card hero"><div class="lbl">Total dos desejos</div><div class="big">${brl(total)}</div>
      <p class="note">Reserva acumulada: ${brl(reserve)} · ${total && reserve >= total ? "dá para realizar todos os desejos 🎉" : total ? `faltam ${brl(total - Math.max(0, reserve))} para realizar tudo` : ""}</p></div>` : ""}
    <div class="card"><h3>Desejos</h3>${open.length ? open.map(row).join("") : `<div class="empty">Nenhum desejo ainda.</div>`}</div>
    ${done.length ? `<div class="card"><h3>Já realizados</h3>${done.map(row).join("")}</div>` : ""}`;
}
