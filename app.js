"use strict";
/* Finanças a Dois — app estático, dados salvos no navegador (localStorage). */
const KEY = "financas-casal-v1";
const PALETTE = ["#2563eb","#f97316","#16a34a","#a855f7","#ec4899","#eab308","#06b6d4","#ef4444","#64748b","#84cc16","#14b8a6","#8b5cf6"];

const defaults = () => ({
  settings: { names: ["Pessoa 1", "Pessoa 2"], initial: 0 },
  cats: [
    ["Moradia","exp","🏠"],["Mercado","exp","🛒"],["Contas (luz/água/internet)","exp","💡"],["Transporte","exp","🚗"],["Saúde","exp","🩺"],
    ["Lazer","exp","🎬"],["Restaurante","exp","🍽️"],["Educação","exp","🎓"],["Viagem","exp","✈️"],["Compras","exp","🛍️"],["Outros","exp","📦"],
    ["Salário","inc","💰"],["Extra","inc","💵"],["Investimentos","inc","📈"]
  ].map(([name, type, icon], i) => ({ name, type, icon, color: PALETTE[i % PALETTE.length] })),
  tx: [],
  wishes: [], // lista de desejos
  shop: [],   // lista de mercado
  bills: [],  // contas fixas da casa (modelos: luz, água, aluguel…)
  savings: [], // cofrinhos: poupança, reserva de emergência, objetivos
  moves: [],   // depósitos (+) e retiradas (−) dos cofrinhos
  goals: {},
  dead: {},   // lançamentos excluídos (id -> quando), necessário para sincronizar exclusões
  mu: 0       // quando categorias/metas/ajustes mudaram pela última vez
});

let sig = {}, metaSig = "";
let S = load();
let today = new Date();
const ym = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const ui = { view: "dash", month: ym(today), year: today.getFullYear(), q: "", fType: "", fWho: "",
  goalTab: "spend", moveFor: null, potOpen: {}, houseEdit: false, pendingBill: null, listTab: "shop", listEdit: null, afterSave: null, goalOpen: {}, repTab: "geral", catEdit: -1, catIcon: "🏷️", catName: "", catType: "exp" };

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.tx) return { ...defaults(), ...s }; } catch (e) {}
  return defaults();
}

/* ---------- carimbo de alterações + mesclagem (sincronização) ---------- */
const metaOf = () => JSON.stringify([S.settings, S.cats, S.goals]);
const COLLS = ["tx", "wishes", "shop", "bills", "savings", "moves"]; // coleções sincronizadas item a item
function initSig() {
  sig = {};
  COLLS.forEach(c => (S[c] || []).forEach(t => { const { u, ...r } = t; sig[t.id] = JSON.stringify(r); }));
  metaSig = metaOf();
}
function stamp() {
  const now = Date.now(), seen = new Set();
  COLLS.forEach(c => (S[c] = S[c] || []).forEach(t => {
    const { u, ...r } = t, s = JSON.stringify(r); seen.add(t.id);
    if (sig[t.id] !== s) { t.u = now; sig[t.id] = s; }
  }));
  Object.keys(sig).forEach(id => { if (!seen.has(id)) { S.dead[id] = now; delete sig[id]; } });
  const m = metaOf(); if (m !== metaSig) { S.mu = now; metaSig = m; }
}
const save = () => { stamp(); localStorage.setItem(KEY, JSON.stringify(S)); if (window.Sync) Sync.push(); };

const canon = s => JSON.stringify([s.settings, s.cats, s.goals, s.dead, ...COLLS.map(c => [...(s[c] || [])].sort((a, b) => a.id < b.id ? -1 : 1))]);
window.getState = () => S;
// Vale a versão mais recente; no empate, os dois aparelhos escolhem a mesma (senão ficariam reenviando sem parar).
const newer = (a, b) => (a.u || 0) !== (b.u || 0) ? (a.u || 0) > (b.u || 0) : JSON.stringify(a) > JSON.stringify(b);
// Troca todos os dados. Só registra exclusões se este aparelho estiver em um casal; fora dele a troca é local
// e não apaga nada do casal caso a pessoa se conecte depois.
function replaceState(next) { S = next; if (!couple()) initSig(); }
// Junta o estado remoto ao local. Retorna true se o local tem algo que o remoto ainda não tem (precisa enviar).
window.mergeRemote = r => {
  if (!r || !Array.isArray(r.tx)) return false;
  const dead = { ...S.dead };
  Object.entries(r.dead || {}).forEach(([id, u]) => { if (!(dead[id] >= u)) dead[id] = u; });
  const merged = {};
  COLLS.forEach(c => {
    const m = new Map((S[c] || []).map(t => [t.id, t]));
    (r[c] || []).forEach(t => { const l = m.get(t.id); if (!l || newer(t, l)) m.set(t.id, t); });
    merged[c] = [...m.values()].filter(t => !((dead[t.id] ?? -1) >= (t.u || 0)));
  });
  // conta da casa removida em um aparelho: descarta os meses que o outro criou sozinho antes de saber da remoção
  merged.tx = merged.tx.filter(t => {
    const del = t.bill && dead[t.bill];
    return !(del && t.id.startsWith("b-") && !t.paid && (t.u || 0) < del && t.date.slice(0, 7) >= ym(new Date(del)));
  });
  const meta = (r.mu || 0) > (S.mu || 0) ? r : S;
  const next = { ...defaults(), settings: meta.settings, cats: meta.cats, goals: meta.goals || {}, mu: meta.mu || 0, ...merged, dead };
  const cn = canon(next);
  if (cn !== canon(S)) {
    S = next; initSig(); localStorage.setItem(KEY, JSON.stringify(S));
    if (editing) editing = S.tx.find(t => t.id === editing.id) || null;
    if (!typing()) render();
  }
  return cn !== canon(r);
};
initSig();

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = v => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = v => (v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + "%";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const typing = () => { const ae = document.activeElement; return !!(ae && ae.closest && ae.closest("#app") && /INPUT|SELECT/.test(ae.tagName)); };
// Última informação do casal (nomes, fotos), guardada no aparelho para o app abrir sem internet.
const COUPLE_KEY = "financas-couple";
let savedCouple = null;
try { const c = JSON.parse(localStorage.getItem(COUPLE_KEY)); if (c && Array.isArray(c.members) && c.profiles) savedCouple = c; } catch (e) {}
window.cacheCouple = c => {
  savedCouple = c;
  try { if (c) localStorage.setItem(COUPLE_KEY, JSON.stringify(c)); else localStorage.removeItem(COUPLE_KEY); } catch (e) {}
};
const couple = () => (window.Account && Account.couple) || savedCouple;
const profileOf = i => { const c = couple(); return c && c.members[+i] ? c.profiles[c.members[+i]] : null; };
const name = i => {
  if (+i === 2) return "Casal";
  const p = profileOf(i);
  return (p && p.name) || S.settings.names[+i];
};
const myIdx = () => { const c = couple(); const me = (window.Account && Account.user && Account.user.uid) || (c && c.me); return c && me ? c.members.indexOf(me) : -1; };
const avatar = (i, cls = "") => {
  if (+i === 2) return `<span class="av ${cls}">♥</span>`;
  const p = profileOf(i);
  if (p && /^data:image\//.test(p.photo || "")) return `<img class="av ${cls}" src="${esc(p.photo)}" alt="">`;
  return `<span class="av ${cls}">${esc((name(i) || "?")[0].toUpperCase())}</span>`;
};
function resizePhoto(file, size = 96) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.75));
    };
    img.onerror = () => rej(new Error("Imagem inválida")); img.src = url;
  });
}
const catOf = n => S.cats.find(c => c.name === n) || { name: n, color: "#94a3b8", icon: "🏷️" };
const monthLabel = k => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const monthShort = (y, m) => new Date(y, m, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
const shiftMonth = (k, n) => { const d = new Date(+k.slice(0, 4), +k.slice(5) - 1 + n, 1); return ym(d); };
const dayStr = d => ym(d) + "-" + String(d.getDate()).padStart(2, "0");
let todayStr = dayStr(today);
// O app pode ficar aberto por dias: atualiza o "hoje" quando a data vira.
function refreshToday() {
  const now = new Date(); if (dayStr(now) === todayStr) return;
  const old = ym(today); today = now; todayStr = dayStr(now);
  if (ui.month === old && old !== ym(now)) { ui.month = ym(now); ui.year = now.getFullYear(); }
  if (!typing()) render();
}

const inMonth = k => S.tx.filter(t => t.date.startsWith(k));
const sum = (arr, type) => arr.filter(t => t.type === type).reduce((a, t) => a + t.amount, 0);
const totals = arr => ({ inc: sum(arr, "inc"), exp: sum(arr, "exp") });
// Saldo inicial de cada pessoa (compatível com o formato antigo, que tinha um valor só)
const initials = () => Array.isArray(S.settings.initials) ? S.settings.initials.map(v => +v || 0) : [+S.settings.initial || 0, 0];
const initialTotal = () => initials().reduce((a, b) => a + b, 0);
const accumulated = k => initialTotal() + S.tx.filter(t => t.date.slice(0, 7) <= k).reduce((a, t) => a + (t.type === "inc" ? t.amount : -t.amount), 0);
const share = (t, i) => +t.who === i ? t.amount : +t.who === 2 ? t.amount / 2 : 0;
function byCategory(arr, type) {
  const m = {};
  arr.filter(t => t.type === type).forEach(t => m[t.cat] = (m[t.cat] || 0) + t.amount);
  return Object.entries(m).map(([cat, v]) => ({ cat, v, color: catOf(cat).color })).sort((a, b) => b.v - a.v);
}

/* ---------- gráficos SVG ---------- */
function donut(items, centerTop, centerSub) {
  const total = items.reduce((a, i) => a + i.v, 0);
  if (!total) return `<div class="empty">Sem dados neste período</div>`;
  let acc = 0;
  const segs = items.map(i => {
    const p = i.v / total * 100; const s = `<circle r="15.9155" cx="21" cy="21" fill="none" stroke="${i.color}" stroke-width="6" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${25 - acc}"/>`;
    acc += p; return s;
  }).join("");
  return `<svg class="donut" viewBox="0 0 42 42">${segs}<text x="21" y="21.5" font-size="3.6" font-weight="700" fill="#0f172a">${centerTop}</text><text x="21" y="25.6" font-size="2.4" fill="#64748b">${centerSub}</text></svg>`;
}
const legend = (items, total) => `<div class="legend">${items.map(i => `<div><i style="background:${i.color}"></i><span>${esc(i.cat)}</span><b>${brl(i.v)}</b><em>${pct(i.v / total)}</em></div>`).join("")}</div>`;

function barChart(rows) {
  const W = 360, H = 170, pb = 20, ph = H - pb, max = Math.max(1, ...rows.flatMap(r => [r.a, r.b]));
  const gw = W / rows.length;
  const bars = rows.map((r, i) => {
    const x = i * gw, ha = r.a / max * (ph - 6), hb = r.b / max * (ph - 6), bw = gw * .32;
    return `<rect x="${x + gw * .15}" y="${ph - ha}" width="${bw}" height="${ha}" rx="2" fill="#16a34a"/><rect x="${x + gw * .15 + bw + 1}" y="${ph - hb}" width="${bw}" height="${hb}" rx="2" fill="#ef4444"/><text x="${x + gw / 2}" y="${H - 5}" font-size="8" text-anchor="middle" fill="#64748b">${r.l}</text>`;
  }).join("");
  return `<svg class="svgc" viewBox="0 0 ${W} ${H}"><line x1="0" x2="${W}" y1="${ph}" y2="${ph}" stroke="#e2e8f0"/>${bars}</svg>
  <div class="note" style="display:flex;gap:14px;justify-content:center"><span><b style="color:#16a34a">■</b> Receitas</span><span><b style="color:#ef4444">■</b> Despesas</span></div>`;
}
function lineChart(rows) {
  const W = 360, H = 120, p = 14;
  const vals = rows.map(r => r.v), min = Math.min(0, ...vals), max = Math.max(1, ...vals), rng = max - min || 1;
  const X = i => p + i * (W - 2 * p) / (rows.length - 1), Y = v => H - 16 - (v - min) / rng * (H - 32);
  const pts = rows.map((r, i) => `${X(i)},${Y(r.v)}`).join(" ");
  const zero = `<line x1="${p}" x2="${W - p}" y1="${Y(0)}" y2="${Y(0)}" stroke="#cbd5e1" stroke-dasharray="3 3"/>`;
  const labels = rows.map((r, i) => `<text x="${X(i)}" y="${H - 3}" font-size="8" text-anchor="middle" fill="#64748b">${r.l}</text>`).join("");
  const dots = rows.map((r, i) => `<circle cx="${X(i)}" cy="${Y(r.v)}" r="2.5" fill="#2563eb"/>`).join("");
  return `<svg class="svgc" viewBox="0 0 ${W} ${H}">${zero}<polyline points="${pts}" fill="none" stroke="#2563eb" stroke-width="2"/>${dots}${labels}</svg>`;
}

/* ---------- views ---------- */
const TITLES = { more:"Mais", dash: "Início", tx: "Extrato", goals: "Metas e poupança", year: "Relatórios", settings: "Ajustes", cats: "Categorias", lists: "Listas", house: "Despesas da casa" };

function render() {
  ensureBillTx([ym(today), shiftMonth(ym(today), 1), ...(ui.view === "house" ? [ui.month] : [])]);
  document.body.dataset.page=ui.view;
  $("#title").textContent = TITLES[ui.view];
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.v === (["house","goals","year","cats","settings"].includes(ui.view) ? "more" : ui.view)));
  const yearView = ui.view === "year" && ui.repTab === "geral", settings = ["settings", "cats", "lists","more"].includes(ui.view);
  $("#period").style.display = settings ? "none" : "flex";
  $("#period").innerHTML = yearView
    ? `<button data-act="prev">‹</button><b>${ui.year}</b><button data-act="next">›</button>`
    : `<button data-act="prev">‹</button><b>${monthLabel(ui.month)}</b><button data-act="next">›</button>`;
  $("#app").innerHTML = ({ more: () => `<button class="card menuitem" data-theme-open>Tema <span class="themeName"></span></button>` + ["goals","house","year","cats","settings"].map(k=>`<button class="card menuitem" data-act="view" data-v="${k}">${TITLES[k]} <span>›</span></button>`).join(""), dash: vDash, tx: vTx, goals: vMetas, year: vReports, settings: vSettings, cats: vCats, lists: vLists, house: vHouse })[ui.view]();
  if(ui.view==="more") document.querySelector(".themeName").textContent=document.querySelector("#themes [aria-pressed=true] span").firstChild.textContent;
  updateBell(); refreshPerson();
}

function vDash() {
  const arr = inMonth(ui.month), t = totals(arr), res = t.inc - t.exp;
  const acc = accumulated(ui.month), prev = accumulated(shiftMonth(ui.month, -1));
  const open = arr.filter(x => x.type === "exp" && !x.paid);
  const openTot = open.reduce((a, x) => a + x.amount, 0);
  const cutoff = ui.month < ym(today) ? new Date(Date.parse(shiftMonth(ui.month,1)+"-01")-86400000).toISOString().slice(0,10) : todayStr;
  const actual = initialTotal()+S.tx.filter(i=>i.paid && i.date<=cutoff && i.date.slice(0,7)<=ui.month).reduce((v,i)=>v+(i.type==="inc"?i.amount:-i.amount),0);
  const incoming=arr.filter(i=>i.type==="inc"&&!i.paid).reduce((v,i)=>v+i.amount,0);
  const cats = byCategory(arr, "exp");
  const ind = [0, 1].map(i => {
    const r = arr.reduce((a, x) => a + (x.type === "inc" ? share(x, i) : 0), 0), d = arr.reduce((a, x) => a + (x.type === "exp" ? share(x, i) : 0), 0);
    return `<div class="card"><h3 class="who">${avatar(i)} ${esc(name(i))}</h3><div class="kpis"><div class="kpi g"><span class="lbl">Receitas</span><b class="pos">${brl(r)}</b></div><div class="kpi r"><span class="lbl">Despesas</span><b class="neg">${brl(d)}</b></div></div></div>`;
  }).join("");
  return `
  <div class="grid two">
   <div>
    <div class="card hero">
      <div class="headline"><span>Saldo até ${new Date(cutoff+"T12:00").toLocaleDateString("pt-BR")}</span><strong>${brl(actual)}</strong>
      <div class="line">Previsão no fim do mês <b>${brl(acc)}</b></div></div>
      <div class="line">A pagar <b>${brl(openTot)}</b></div>
      <div class="line">A receber <b>${brl(incoming)}</b></div>
      <div class="kpis"><div class="kpi g"><span class="lbl">Receitas previstas</span><b class="pos">${brl(t.inc)}</b></div><div class="kpi r"><span class="lbl">Despesas previstas</span><b class="neg">${brl(t.exp)}</b></div></div>
      <div style="margin-top:12px"><div class="line"><span>Resultado previsto</span><b class="${res < 0 ? "neg" : "pos"}">${brl(res)}</b></div><div class="line"><span>Saldo mês anterior</span><b>${brl(prev)}</b></div></div>
      </div>
    ${ui.month===ym(today)?alertBanner():""}
    <div class="card">${balancesCard()}</div>
    ${reserveCard(ui.month)}
    <div class="grid two">${ind}</div>
   </div>
   <div class="card"><h3>Despesas por categoria</h3><div class="donutWrap">${donut(cats, brl(t.exp), "Despesas totais")}${cats.length ? legend(cats, t.exp) : ""}</div></div>
  </div>`;
}

function vSettings() {
  const cf = cfg();
  const A = window.Account || { ready: false, profile: {} }, c = couple();
  const myAv = () => A.profile.photo ? `<img class="av lg" src="${esc(A.profile.photo)}" alt="">` : `<span class="av lg">${esc((A.profile.name || "?")[0].toUpperCase())}</span>`;
  const profileForm = `<div class="prow">${myAv()}<div style="flex:1">
      <label class="fld" style="margin:0">Seu nome<input id="pName" value="${esc(A.profile.name || "")}" maxlength="30" placeholder="Como você quer aparecer"></label></div></div>
      <div class="btnrow" style="margin:8px 0 12px"><label class="btn ghost sm" style="cursor:pointer">Escolher foto<input type="file" id="pPhoto" accept="image/*" hidden></label>
      ${A.profile.photo ? `<button class="btn ghost sm" data-act="rmphoto">Remover foto</button>` : ""}</div>`;
  let syncCard;
  if (!window.FIREBASE_CONFIG) {
    syncCard = `<div class="card"><h3>Conta e casal</h3><p class="note">Sincronização desativada. Para entrar com Google e compartilhar os lançamentos com a pessoa parceira, siga o passo a passo do arquivo <b>SYNC.md</b> (cerca de 10 minutos, gratuito).</p></div>`;
  } else if (!A || !A.ready) {
    syncCard = `<div class="card"><h3>Conta e casal</h3><p class="note">Carregando…</p></div>`;
  } else if (!A.user) {
    syncCard = `<div class="card"><h3>Conta e casal</h3><p class="note">Entre com sua conta Google. Cada pessoa usa a sua; depois vocês se conectam ao mesmo casal por um código de convite.</p><button class="btn" data-act="login">Entrar com Google</button></div>`;
  } else if (!c) {
    syncCard = `<div class="card"><h3>Seu perfil</h3>${profileForm}
      <button class="btn" data-act="mkcouple">Criar casal e gerar convite</button>
      <label class="fld" style="margin-top:16px">Recebeu um código do(a) parceiro(a)?<input id="joinCode" placeholder="Cole o código aqui" autocomplete="off"></label>
      <button class="btn ghost" data-act="joincouple">Entrar no casal</button>
      <p class="note" style="margin-top:12px">Conectado como ${esc(A.user.email || "")} · <a href="#" data-act="logout">sair</a></p></div>`;
  } else {
    const other = [0, 1].find(i => i !== myIdx());
    const partner = c.members.length > 1
      ? `<div class="prow">${avatar(other, "lg")}<div><b>${esc(name(other))}</b><br><span class="note">parceiro(a) conectado(a)</span></div></div>`
      : `<p class="note">Aguardando a outra pessoa entrar com o código abaixo.</p>`;
    syncCard = `<div class="card"><h3>Seu perfil</h3>${profileForm}</div>
      <div class="card"><h3>Nosso casal</h3>${partner}
      <p class="note" style="margin-top:12px">Código de convite (envie só para a pessoa parceira):</p>
      <div class="line"><b style="word-break:break-all;user-select:all">${esc(c.id)}</b></div>
      <p class="note" id="syncStatus">${esc(A.status || "")}</p>
      <div class="btnrow"><button class="btn ghost" data-act="copycode">Copiar código</button><button class="btn danger" data-act="disconnect">Desconectar deste aparelho</button><button class="btn ghost" data-act="logout">Sair da conta</button></div></div>`;
  }
  const namesCard = c ? "" : `
    <label class="fld">Nome 1<input id="n0" value="${esc(S.settings.names[0])}"></label>
    <label class="fld">Nome 2<input id="n1" value="${esc(S.settings.names[1])}"></label>`;
  return `
  <div class="grid two"><div>
   ${syncCard}
   <div class="card"><h3>Casal</h3>${namesCard}
    <p class="note" style="margin:0 0 8px">Saldo de cada um antes do primeiro lançamento. Os gráficos e o saldo acumulado usam a <b>soma</b> dos dois.</p>
    ${[0, 1].map(i => `<label class="fld">Saldo inicial de ${esc(name(i))}<input id="init${i}" type="number" step="0.01" value="${initials()[i] || ""}" placeholder="0,00"></label>`).join("")}
    <div class="line"><span>Saldo inicial do casal</span><b id="initSum">${brl(initialTotal())}</b></div></div>
   <div class="card"><h3>💰 Reserva</h3>
    <label class="fld">Meta de reserva (R$)<input id="reserveGoal" type="number" min="0" step="100" value="${cf.reserveGoal || ""}" placeholder="Ex.: 30000"></label>
    <label class="fld">Meta de poupança mensal (% da renda)<input id="saveRate" type="number" min="0" max="100" step="1" value="${cf.saveRate}"></label>
    <p class="note">A reserva é o saldo acumulado do casal (saldo inicial + receitas − despesas).</p></div>
   <div class="card"><h3>⏰ Alertas de vencimento</h3>
    <label class="chk2"><input type="checkbox" id="alertOn" ${cf.alertsOn ? "checked" : ""}> Avisar sobre contas a vencer (vale para o casal)</label>
    <label class="fld" style="margin-top:10px">Avisar quantos dias antes (separe por vírgula)<input id="alertDays" value="${esc(cf.alertDays.join(", "))}" placeholder="7, 3, 1, 0"></label>
    <label class="chk2"><input type="checkbox" id="alertNotify" ${cf.notify ? "checked" : ""}> Notificações neste aparelho</label>
    <p class="note">Contas não pagas aparecem no painel e no 🔔 quando faltam até o maior prazo acima (0 = no dia). Contas vencidas aparecem sempre. As notificações disparam quando o app é aberto e enquanto ele estiver aberto ou instalado em segundo plano; avisos com o app totalmente fechado exigiriam um servidor de push.</p></div>
   <div class="card"><h3>Dados</h3><div class="btnrow">
     <button class="btn" data-act="export">Exportar backup</button>
     <label class="btn ghost" style="cursor:pointer">Importar backup<input type="file" id="imp" accept=".json" hidden></label>
     <button class="btn ghost" data-act="demo">Carregar exemplo</button>
     <button class="btn danger" data-act="wipe">Apagar tudo</button></div>
     <p class="note">${c ? "Os dados ficam neste aparelho e sincronizam com o casal. <b>Apagar tudo</b> e <b>Importar backup</b> valem para os dois." : "Os dados ficam salvos <b>só neste aparelho/navegador</b>. Para usar nos dois celulares, conectem-se ao mesmo casal ou exporte o backup e importe no outro aparelho."}</p></div>
  </div><div class="card"><h3>Categorias</h3>
    <p class="note">${S.cats.filter(c => !c.off).length} categorias ativas. Crie, edite, escolha ícones e ative ou desative.</p>
    <button class="btn" data-act="view" data-v="cats">Gerenciar categorias</button></div></div>`;
}

/* ---------- modal ---------- */
const dlg = $("#dlg"), form = $("#form");
let editing = null;
function fillCats(type, sel) {
  form.cat.innerHTML = S.cats.filter(c => c.type === type && (!c.off || c.name === sel)).map(c => `<option ${c.name === sel ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  $("#paidLbl").textContent = type === "exp" ? "Já foi pago" : "Já foi recebido";
}
function openForm(id, pre = {}) {
  editing = id ? S.tx.find(t => t.id === id) : null;
  const t = editing || { type: "exp", desc: "", amount: "", date: ui.month === ym(today) ? todayStr : ui.month + "-01", cat: "", who: myIdx() >= 0 ? String(myIdx()) : "2", paid: true, ...pre };
  $("#dlgTitle").textContent = editing ? "Editar lançamento" : "Novo lançamento";
  form.who.innerHTML = `<option value="" hidden>Escolha…</option>` + ["0", "1", "2"].map(w => `<option value="${w}" ${t.who === w ? "selected" : ""}>${esc(name(w))}</option>`).join("");
  form.type.value = t.type; fillCats(t.type, t.cat);
  form.desc.value = t.desc; form.amount.value = t.amount; form.date.value = t.date; form.paid.checked = editing ? t.paid : t.paid && t.date<=todayStr; form.repeat.value = 1;
  form.rep.value = "once"; $("#repN").hidden = true;
  $("#repeatWrap").hidden = !!editing; $("#delBtn").hidden = !editing;
  $("#scanWrap").hidden = !!editing; $("#scanMsg").textContent = "";
  dlg.showModal();
}
form.addEventListener("change", e => {
  if (e.target.name === "type") fillCats(e.target.value);
  if(e.target.name==="date" && !editing && form.date.value>todayStr) form.paid.checked=false;
  if (e.target.name === "rep") { const v = e.target.value; $("#repN").hidden = v === "once"; form.repeat.value = v === "fixed" ? 12 : 2; }
});
$("#cancelBtn").onclick = () => dlg.close();
$("#delBtn").onclick = () => { if (confirm("Excluir este lançamento?")) { S.tx = S.tx.filter(t => t !== editing); save(); dlg.close(); render(); } };
form.addEventListener("submit", () => {
  const d = {
    type: form.type.value, desc: form.desc.value.trim(), amount: Math.round(parseFloat(form.amount.value) * 100) / 100,
    date: form.date.value, cat: form.cat.value, who: form.who.value, paid: form.paid.checked
  };
  if (!editing && ui.pendingBill) d.bill = ui.pendingBill; // lançado a partir de uma conta fixa da casa
  if (!d.desc || !(d.amount > 0) || !d.date) return;
  d.paidAt = d.paid ? (editing && editing.paid && editing.paidAt) || todayStr : undefined;
  if (editing) Object.assign(editing, d);
  else {
    const rep = form.rep.value, n = rep === "once" ? 1 : Math.max(1, Math.min(60, +form.repeat.value || 1)), grp = n > 1 ? uid() : undefined, [Y, M, D] = d.date.split("-").map(Number);
    for (let i = 0; i < n; i++) {
      const last = new Date(Y, M - 1 + i + 1, 0).getDate(), dd = new Date(Y, M - 1 + i, Math.min(D, last));
      const date = dd.getFullYear() + "-" + String(dd.getMonth() + 1).padStart(2, "0") + "-" + String(dd.getDate()).padStart(2, "0");
      // lançamento de uma conta da casa usa id fixo (conta+mês): evita duplicar entre aparelhos
      const fixedId = d.bill && i === 0 ? billTxId({ id: d.bill }, date.slice(0, 7)) : null;
      if (fixedId) S.tx = S.tx.filter(t => t.id !== fixedId);
      S.tx.push({
        ...d, id: fixedId || uid(), date, paid: i === 0 ? d.paid : false,
        ...(rep === "inst" && n > 1 ? { inst: i + 1, instTotal: n, grp } : {}),
        ...(rep === "fixed" ? { fixed: true, grp } : {})
      });
    }
  }
  ui.month = d.date.slice(0, 7);
  if (ui.afterSave) { ui.afterSave(); ui.afterSave = null; }
  save(); render();
});
dlg.addEventListener("close", () => { ui.afterSave = null; ui.pendingBill = null; });

/* ---------- eventos ---------- */
function exportJSON() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: "application/json" }));
  a.download = "financas-casal-" + todayStr + ".json"; a.click();
}
function demo() {
  if (couple()) return alert("O exemplo substituiria os lançamentos de vocês dois. Para usá-lo, desconecte-se do casal antes.");
  if (S.tx.length && !confirm("Isso substitui seus dados atuais pelo exemplo. Continuar?")) return;
  replaceState(defaults()); S.settings.names = ["Ana", "Bruno"]; S.settings.initials = [1500, 2500];
  const y = today.getFullYear(), rnd = (a, b) => Math.round(a + Math.random() * (b - a));
  const mk = (type, desc, amount, m, day, cat, who, paid = true, extra = {}) => S.tx.push({ id: uid(), type, desc, amount, date: `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`, cat, who, paid, ...extra });
  const upto = today.getMonth() + 1, F = { fixed: true };
  for (let m = 1; m <= 12; m++) {
    const cur = m === upto, past = m <= upto;
    // fixos e parcelas existem o ano todo (alimentam as projeções); o resto só até o mês atual
    mk("inc", "Salário Ana", 4800, m, 5, "Salário", "0", m < upto || (cur && today.getDate() >= 5), F);
    mk("inc", "Salário Bruno", 5200, m, 5, "Salário", "1", m < upto || (cur && today.getDate() >= 5), F);
    mk("exp", "Academia", 180, m, 8, "Saúde", "0", m < upto || (cur && today.getDate() >= 8), F);
    mk("exp", "Celular", 399.9, m, 14, "Compras", "0", m < upto || (cur && today.getDate() >= 14), { inst: m, instTotal: 12 });
    if (!past) continue;
    mk("exp", "Mercado", rnd(1100, 1600), m, 12, "Mercado", "2");
    mk("exp", "Combustível", rnd(350, 550), m, 18, "Transporte", "1");
    mk("exp", "Jantar fora", rnd(120, 380), m, 22, "Restaurante", "2");
    mk("exp", "Cinema e passeios", rnd(80, 300), m, 25, "Lazer", "2");
    if (m % 4 === 0) mk("exp", "Viagem de fim de semana", rnd(900, 1800), m, 20, "Viagem", "2");
    if (m % 3 === 0) mk("inc", "Renda extra", rnd(400, 1200), m, 28, "Extra", "0");
  }
  S.goals = { Mercado: 1500, Restaurante: 300, Lazer: 250, Transporte: 500 };
  S.settings.reserveGoal = 30000; S.settings.saveRate = 20;
  // cofrinhos de exemplo
  const pot = (n, kind, who, goal, deposits) => {
    const p = { id: uid(), name: n, kind, who, goal, icon: POT_KINDS[kind][0] }; S.savings.push(p);
    deposits.forEach(([m, v, note]) => S.moves.push({ id: uid(), sav: p.id, amount: v, date: `${y}-${String(Math.min(12, m)).padStart(2, "0")}-05`, note: note || "" }));
  };
  pot("Reserva da Ana", "emergency", "0", 0, [[1, 4000, "Saldo inicial"], [4, 800], [7, 800], [10, 800]]);
  pot("Reserva do Bruno", "emergency", "1", 0, [[1, 2500, "Saldo inicial"], [5, 600], [9, 600]]);
  pot("Poupança do casal", "free", "2", 0, [[1, 6000, "Saldo inicial"], [6, 1000], [11, -500, "Conserto do carro"]]);
  pot("Viagem", "goal", "2", 8000, [[3, 1500], [8, 1500]]);
  // contas fixas da casa + lançamentos ligados a elas (meses passados e atual)
  const mkBill = (n, icon, day, cat, amount) => { const b = { id: uid(), name: n, icon, day, cat, amount, who: "2", from: `${y}-01`, alarm: DEFAULT_ALARM }; S.bills.push(b); return b; };
  const bl = [mkBill("Aluguel", "🏠", 10, "Moradia", 2300), mkBill("Condomínio", "🏢", 5, "Moradia", 480),
    mkBill("Luz", "💡", 10, "Contas (luz/água/internet)", 260), mkBill("Água", "🚰", 12, "Contas (luz/água/internet)", 95),
    mkBill("Internet", "🌐", 20, "Contas (luz/água/internet)", 120), mkBill("Gás", "🔥", 15, "Contas (luz/água/internet)", 110)];
  const upM = today.getMonth() + 1;
  for (let m = 1; m <= 12; m++) bl.forEach(b => {
    const rent = b.name === "Aluguel";            // aluguel existe o ano todo (alimenta as projeções)
    if (!rent && (m < upM - 3 || m > upM)) return;
    const day = Math.min(b.day, 28), cur = m === upM;
    S.tx.push({ id: uid(), type: "exp", desc: b.name, amount: rent ? b.amount : Math.round(b.amount * (0.9 + Math.random() * 0.25) * 100) / 100, date: `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`, cat: b.cat, who: "2", paid: m < upM || (cur && day <= today.getDate()), bill: b.id, ...(rent ? { fixed: true } : {}) });
  });
  const soon = d => { const x = new Date(today.getFullYear(), today.getMonth(), today.getDate() + d); return ym(x) + "-" + String(x.getDate()).padStart(2, "0"); };
  S.tx.push({ id: uid(), type: "exp", desc: "Internet", amount: 119.9, date: soon(2), cat: "Contas (luz/água/internet)", who: "2", paid: false });
  S.tx.push({ id: uid(), type: "exp", desc: "Cartão de crédito", amount: 1480, date: soon(5), cat: "Outros", who: "2", paid: false });
  S.wishes.push({ id: uid(), name: "Aspirador robô", price: 1800, prio: 2, who: "2", link: "", done: false },
    { id: uid(), name: "Viagem para a serra", price: 3500, prio: 1, who: "2", link: "", done: false },
    { id: uid(), name: "Fone de ouvido", price: 450, prio: 3, who: "0", link: "", done: false });
  S.shop.push({ id: uid(), name: "Arroz", qty: 2, price: 28, done: false }, { id: uid(), name: "Café", qty: 1, price: 22, done: false },
    { id: uid(), name: "Leite", qty: 6, price: 5.5, done: true });
  save(); render();
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]"); if (!el) return;
  const a = el.dataset.act;
  if (a === "view") { ui.view = el.dataset.v; render(); scrollTo(0, 0); }
  else if (a === "prev" || a === "next") {
    const n = a === "prev" ? -1 : 1;
    if (ui.view === "year" && ui.repTab === "geral") ui.year += n; else { ui.month = shiftMonth(ui.month, n); ui.year = +ui.month.slice(0, 4); }
    render();
  }
  else if (a === "new") openForm();
  else if (a === "edit") { if (!e.target.classList.contains("tg")) openForm(el.dataset.id); }
  else if (a === "toggle") { const t = S.tx.find(x => x.id === el.dataset.id); t.paid = !t.paid; t.paidAt = t.paid ? todayStr : undefined; save(); render(); }
  else if (a === "setmonth") { ui.month = el.dataset.k; ui.year = +ui.month.slice(0, 4); render(); }
  else if (a === "reptab") { ui.repTab = el.dataset.t; render(); }
  else if (a === "goaltab") { ui.goalTab = el.dataset.t; render(); }
  else if (a === "gosave") { ui.view = "goals"; ui.goalTab = "save"; render(); scrollTo(0, 0); }
  else if (a === "savadd") {
    const n = $("#potName").value.trim(); if (!n) return $("#potName").focus();
    const kind = $("#potKind").value, p = { id: uid(), name: n, kind, who: $("#potWho").value, goal: parseFloat($("#potGoal").value) || 0, icon: POT_KINDS[kind][0] };
    S.savings.push(p);
    const init = parseFloat($("#potInit").value) || 0;
    if (init > 0) S.moves.push({ id: uid(), sav: p.id, amount: init, date: todayStr, note: "Saldo inicial" });
    save(); render();
  }
  else if (a === "savmove") { ui.moveFor = { id: el.dataset.id, k: el.dataset.k }; render(); const i = $("#moveAmt"); if (i) i.focus(); }
  else if (a === "savmovecancel") { ui.moveFor = null; render(); }
  else if (a === "savmoveok") {
    const mv = ui.moveFor, p = S.savings.find(x => x.id === mv.id), v = parseFloat($("#moveAmt").value);
    if (!(v > 0)) return $("#moveAmt").focus();
    if (mv.k === "out" && v > potBal(p) + 0.005) return alert("Valor maior que o saldo do cofrinho (" + brl(potBal(p)) + ").");
    S.moves.push({ id: uid(), sav: p.id, amount: mv.k === "out" ? -v : v, date: $("#moveDate").value || todayStr, note: $("#moveNote").value.trim() });
    ui.moveFor = null; save(); render();
  }
  else if (a === "savhist") { ui.potOpen[el.dataset.id] = !ui.potOpen[el.dataset.id]; render(); }
  else if (a === "movedel") { if (confirm("Remover esta movimentação?")) { S.moves = S.moves.filter(m => m.id !== el.dataset.id); save(); render(); } }
  else if (a === "savdel") {
    const p = S.savings.find(x => x.id === el.dataset.id);
    if (confirm(`Excluir o cofrinho "${p.name}" (${brl(potBal(p))}) e todo o histórico dele?`)) {
      S.moves = S.moves.filter(m => m.sav !== p.id); S.savings = S.savings.filter(x => x.id !== p.id); save(); render();
    }
  }
  else if (a === "houseedit") { ui.houseEdit = !ui.houseEdit; render(); }
  else if (a === "houseseed") {
    BILL_DEFAULTS.forEach(([n, icon, day, cat]) => S.bills.push({ id: uid(), name: n, icon, day, cat, amount: 0, who: "2", from: ym(today), alarm: DEFAULT_ALARM }));
    save(); render();
  }
  else if (a === "billadd") {
    const n = $("#billName").value.trim(); if (!n) return $("#billName").focus();
    const d = $("#billDate").value; if (!d) return alert("Informe a data de vencimento.");
    S.bills.push({ id: uid(), name: n, icon: "🧾", day: +d.slice(8), from: d.slice(0, 7), cat: defaultBillCat(), amount: parseFloat($("#billAmount").value) || 0, who: "2", alarm: parseInt($("#billAlarm").value) });
    ui.houseEdit = false; ui.month = d.slice(0, 7) < ym(today) ? ui.month : d.slice(0, 7);
    save(); render();
  }
  else if (a === "billdel") {
    if (confirm("Remover esta despesa da lista? Os meses já pagos continuam no histórico; os próximos meses ainda não pagos são removidos.")) {
      const id = el.dataset.id, cur = ym(today);
      S.tx = S.tx.filter(t => !(t.bill === id && !t.paid && t.date.slice(0, 7) >= cur));
      S.bills = S.bills.filter(b => b.id !== id); save(); render();
    }
  }
  else if (a === "billlaunch") {
    const b = S.bills.find(x => x.id === el.dataset.id);
    ui.pendingBill = b.id;
    openForm(null, { desc: b.name, amount: b.amount ? String(b.amount) : "", date: billDate(ui.month, b.day), cat: b.cat || "", who: String(b.who ?? "2"), paid: false });
  }
  else if (a === "billpay") {
    const txs = inMonth(ui.month).filter(t => t.bill === el.dataset.id), allPaid = txs.every(t => t.paid);
    txs.forEach(t => { t.paid = !allPaid; t.paidAt = t.paid ? todayStr : undefined; }); save(); render();
  }
  else if (a === "cathouse") { const c = S.cats[+el.dataset.i]; c.house = !isHouseCat(c.name); save(); render(); }
  else if (a === "bell") { ui.month=ym(today); ui.view = "dash"; render(); scrollTo(0, 0); }
  else if (a === "listtab") { ui.listTab = el.dataset.t; ui.listEdit = null; render(); }
  else if (a === "listpdf") downloadList(ui.listTab);
  else if (a === "listedit") { ui.listEdit = el.dataset.id; render(); const i = $("#eName"); if (i) i.focus(); }
  else if (a === "listcancel") { ui.listEdit = null; render(); }
  else if (a === "listsave") {
    const wish = ui.listTab === "wish", i = (wish ? S.wishes : S.shop).find(x => x.id === ui.listEdit), n = $("#eName").value.trim();
    if (i) {
      if (!n) return $("#eName").focus(); const sector=wish?"":readSector("editSector"); if(sector===null)return; if(!wish) folded.delete(sector || guessSector(n));
      i.name = n; i.price = Math.max(0, parseFloat($("#ePrice").value) || 0);
      if (wish) { i.prio = +$("#ePrio").value; i.who = $("#eWho").value; i.link = $("#eLink").value.trim(); }
      else { i.qty = Math.max(1, parseInt($("#eQty").value) || 1); i.sector = sector; }
      save();
    }
    ui.listEdit = null; render();
  }
  else if (a === "shopadd") {
    const n = $("#shopName").value.trim(); if (!n) return $("#shopName").focus();
    const sector=readSector("sector"); if(sector===null)return; folded.delete(sector || guessSector(n)); S.shop.push({ sector, id: uid(), name: n, qty: Math.max(1, parseInt($("#shopQty").value) || 1), price: Math.max(0,parseFloat($("#shopPrice").value) || 0), done: false });
    ui.adding=true; save(); render(); $("#shopName").focus();
  }
  else if (a === "shoptoggle") { const i = S.shop.find(x => x.id === el.dataset.id); i.done = !i.done; save(); render(); }
  else if(a==="pending"){ui.onlyPending=!ui.onlyPending;ui.listEdit=null;render()}
  else if (a === "shopdel") { if(!confirm("Remover este item?"))return; S.shop = S.shop.filter(x => x.id !== el.dataset.id); save(); render(); }
  else if (a === "shopclear") { if (confirm("Remover os itens já comprados da lista?")) { S.shop = S.shop.filter(x => !x.done); save(); render(); } }
  else if (a === "shopbuy") {
    const got = S.shop.filter(x => x.done), total = got.reduce((s, x) => s + (+x.price || 0) * (+x.qty || 1), 0);
    ui.afterSave = () => { S.shop = S.shop.filter(x => !x.done); };
    openForm(null, { desc: "Compra de mercado", amount: total ? total.toFixed(2) : "", cat: S.cats.some(c => c.name === "Mercado" && !c.off) ? "Mercado" : "", who: myIdx() >= 0 ? String(myIdx()) : "2" });
  }
  else if (a === "wishadd") {
    const n = $("#wishName").value.trim(); if (!n) return $("#wishName").focus();
    S.wishes.push({ id: uid(), name: n, price: parseFloat($("#wishPrice").value) || 0, prio: +$("#wishPrio").value, who: $("#wishWho").value, link: $("#wishLink").value.trim(), done: false });
    save(); render();
  }
  else if (a === "wishtoggle") { const i = S.wishes.find(x => x.id === el.dataset.id); i.done = !i.done; save(); render(); }
  else if (a === "wishdel") { const i = S.wishes.find(x => x.id === el.dataset.id); if (!i || !confirm(`Excluir o desejo "${i.name}"?${couple() ? " Ele some nos dois celulares." : ""}`)) return; S.wishes = S.wishes.filter(x => x.id !== el.dataset.id); save(); render(); }
  else if (a === "wishbuy") {
    const i = S.wishes.find(x => x.id === el.dataset.id);
    ui.afterSave = () => { i.done = true; };
    openForm(null, { desc: i.name, amount: i.price ? String(i.price) : "", who: String(i.who ?? "2"), cat: S.cats.some(c => c.name === "Compras" && !c.off) ? "Compras" : "" });
  }
  else if (a === "goalchart") { ui.goalOpen[el.dataset.c] = !ui.goalOpen[el.dataset.c]; render(); }
  else if (a === "pickicon") { ui.catIcon = el.dataset.i; render(); }
  else if (a === "cattype") { ui.catType = el.dataset.t; render(); }
  else if (a === "editcat") { const c = S.cats[+el.dataset.i]; ui.catEdit = +el.dataset.i; ui.catName = c.name; ui.catIcon = c.icon || "🏷️"; ui.catType = c.type; render(); scrollTo(0, 0); }
  else if (a === "cancelcat") { ui.catEdit = -1; ui.catName = ""; ui.catIcon = "🏷️"; render(); }
  else if (a === "gomonth") { ui.month = el.dataset.k; ui.view = "dash"; render(); scrollTo(0, 0); }
  else if (a === "login") Sync.login();
  else if (a === "logout") { e.preventDefault(); if (confirm("Sair da conta neste aparelho?")) Sync.logout(); }
  else if (a === "mkcouple") Sync.createCouple();
  else if (a === "joincouple") Sync.joinCouple(($("#joinCode").value || "").trim().toLowerCase());
  else if (a === "disconnect") { if (confirm("Desconectar deste aparelho? Os dados continuam aqui, mas deixam de sincronizar.")) Sync.disconnect(); }
  else if (a === "copycode") navigator.clipboard && navigator.clipboard.writeText(couple().id).then(() => alert("Código copiado."));
  else if (a === "rmphoto") Sync.saveProfile(undefined, "");
  else if (a === "export") exportJSON();
  else if (a === "demo") demo();
  else if (a === "wipe") { 
    const both = !!couple();
    if (confirm(both ? "ATENÇÃO: isso apaga os lançamentos e configurações DOS DOIS, neste e no aparelho do(a) parceiro(a). Continuar?" : "Apagar TODOS os lançamentos e configurações deste aparelho?")
      && confirm(both ? "Tem certeza? Os dados do casal inteiro serão apagados e não dá para desfazer (faça um backup antes)." : "Tem certeza? Não dá para desfazer (faça um backup antes).")) { replaceState(defaults()); save(); render(); }
  }
  else if (a === "addcat") {
    const n = ui.catName.trim(), ed = ui.catEdit >= 0 ? S.cats[ui.catEdit] : null;
    if (!n) return alert("Informe a descrição da categoria.");
    if (S.cats.some(c => c.name === n && c !== ed)) return alert("Já existe uma categoria com esse nome.");
    if (ed) {
      const old = ed.name, used = S.tx.some(t => t.cat === old) || S.bills.some(b => b.cat === old);
      if (n !== old) { [...S.tx, ...S.bills].forEach(t => { if (t.cat === old) t.cat = n; }); if (old in S.goals) { S.goals[n] = S.goals[old]; delete S.goals[old]; } ed.name = n; }
      ed.icon = ui.catIcon; if (!used) ed.type = ui.catType;
    } else S.cats.push({ name: n, type: ui.catType, icon: ui.catIcon, color: PALETTE[S.cats.length % PALETTE.length] });
    ui.catEdit = -1; ui.catName = ""; ui.catIcon = "🏷️"; save(); render();
  }
  else if (a === "delcat") {
    const c = S.cats[+el.dataset.i];
    if (S.tx.some(t => t.cat === c.name)) return alert("Esta categoria tem lançamentos; edite-os antes de remover.");
    if (S.bills.some(b => b.cat === c.name)) return alert("Esta categoria é usada por uma conta da aba Casa; remova a conta ou apenas desative a categoria.");
    S.cats.splice(+el.dataset.i, 1); ui.catEdit = -1; save(); render();
  }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "catName") ui.catName = t.value;
  else if (t.id === "q") { ui.q = t.value; const p = t.selectionStart; render(); const q = $("#q"); q.focus(); q.setSelectionRange(p, p); }
});
document.addEventListener("keydown", e => {
  if (e.key !== "Enter") return;
  const m = { eName: "editOk", eQty: "editOk", ePrice: "editOk", eLink: "editOk", potName: "potAddBtn", moveAmt: "moveOk", moveNote: "moveOk", billName: "billAddBtn", billAmount: "billAddBtn", shopName: "shopAddBtn", shopQty: "shopAddBtn", shopPrice: "shopAddBtn", wishName: "wishAddBtn", wishPrice: "wishAddBtn", wishLink: "wishAddBtn" }[e.target.id];
  if (m) { e.preventDefault(); document.getElementById(m).click(); }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "fType") { ui.fType = t.value; render(); }
  else if (t.id === "fWho") { ui.fWho = t.value; render(); }
  else if (t.dataset.goal) { const v = parseFloat(t.value); if (v > 0) S.goals[t.dataset.goal] = v; else delete S.goals[t.dataset.goal]; save(); render(); }
  else if (t.dataset.catoff !== undefined) { S.cats[+t.dataset.catoff].off = !t.checked; save(); render(); }
  else if (t.dataset.bill) {
    const b = S.bills.find(x => x.id === t.dataset.bill), f = t.dataset.f;
    const cur = ym(today), future = S.tx.filter(x => x.bill === b.id && !x.paid && x.date.slice(0, 7) >= cur); // meses futuros ainda não pagos
    if (f === "name") { b.name = t.value.trim() || b.name; future.forEach(x => { x.desc = b.name; }); }
    else if (f === "amount") { b.amount = parseFloat(t.value) || 0; future.forEach(x => { x.amount = b.amount; }); }
    else if (f === "day") { b.day = Math.min(31, Math.max(1, parseInt(t.value) || 1)); future.forEach(x => { x.date = billDate(x.date.slice(0, 7), b.day); }); }
    else if (f === "alarm") b.alarm = parseInt(t.value);
    save(); render();
  }
  else if (t.id === "emMonths") { S.settings.emergencyMonths = Math.min(36, Math.max(1, parseInt(t.value) || 6)); save(); render(); }
  else if (t.id === "reserveGoal") { S.settings.reserveGoal = Math.max(0, parseFloat(t.value) || 0); save(); render(); }
  else if (t.id === "saveRate") { S.settings.saveRate = Math.min(100, Math.max(0, parseFloat(t.value) || 0)); save(); render(); }
  else if (t.id === "alertOn") { S.settings.alertsOn = t.checked; save(); updateBell(); }
  else if (t.id === "alertDays") { S.settings.alertDays = t.value; save(); render(); }
  else if (t.id === "alertNotify") {
    if (!t.checked) { localStorage.removeItem("financas-notify"); return; }
    if (typeof Notification === "undefined") { t.checked = false; return alert("Este navegador não suporta notificações."); }
    Notification.requestPermission().then(p => {
      if (p === "granted") { localStorage.setItem("financas-notify", "1"); runNotifications(); }
      else { t.checked = false; alert("Permissão negada. Libere as notificações nas configurações do navegador."); }
    });
  }
  else if (t.id === "n0" || t.id === "n1") { S.settings.names[+t.id[1]] = t.value.trim() || "Pessoa " + (+t.id[1] + 1); save(); }
  else if (t.id === "pName") Sync.saveProfile(t.value.trim());
  else if (t.id === "pPhoto" && t.files[0]) resizePhoto(t.files[0]).then(p => Sync.saveProfile(undefined, p)).catch(() => alert("Não foi possível ler a imagem."));
  else if (t.id === "init0" || t.id === "init1") {
    const v = initials(); v[+t.id[4]] = parseFloat(t.value) || 0;
    S.settings.initials = v; delete S.settings.initial; save();
    $("#initSum").textContent = brl(initialTotal());
  }
  else if (t.id === "imp" && t.files[0]) {
    const r = new FileReader();
    r.onload = () => { try { const d = JSON.parse(r.result); if (!d.tx || !d.settings) throw 0; if (confirm(couple() ? "Substituir os dados atuais pelo backup? Isso vale para os DOIS aparelhos do casal." : "Substituir os dados atuais pelo backup?")) { replaceState({ ...defaults(), ...d }); save(); render(); } } catch (_) { alert("Arquivo de backup inválido."); } };
    r.readAsText(t.files[0]);
  }
});

render();
runNotifications();
setInterval(refreshToday, 60 * 1000);
setInterval(runNotifications, 30 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { refreshToday(); updateBell(); runNotifications(); } });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
