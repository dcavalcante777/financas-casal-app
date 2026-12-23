// Contas, casal e sincronização em tempo real (Firebase Auth com Google + Firestore).
//  - users/{uid}    -> { coupleId }          (qual casal este usuário participa)
//  - couples/{id}   -> { members:[uid,uid], profiles:{uid:{name,photo}}, data:"<json>", updated }
// members[0] = quem criou o casal (pessoa 0), members[1] = quem entrou pelo convite (pessoa 1).
// A mesclagem dos lançamentos é feita no app.js (mergeRemote).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, arrayUnion } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const cfg = window.FIREBASE_CONFIG;
const PROFILE_KEY = "financas-profile";
const A = window.Account = { ready: false, user: null, couple: null, status: "", profile: loadProfile() };
let auth, db, ref, unsub, timer;

function loadProfile() { try { return JSON.parse(localStorage.getItem(PROFILE_KEY)) || {}; } catch (e) { return {}; } }
const rerender = () => { if (typeof window.render === "function") window.render(); };
const status = s => {
  A.status = s;
  const el = document.getElementById("syncStatus");
  if (el) el.textContent = s;
};
const hhmm = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const errMsg = e => e && (e.code || e.message) || String(e);

async function push() {
  if (!ref) return;
  try {
    await updateDoc(ref, { data: JSON.stringify(window.getState()), updated: Date.now() });
    status("Sincronizado ✓ " + hhmm());
  } catch (e) { status("Falha ao enviar: " + errMsg(e)); }
}
const schedulePush = () => { clearTimeout(timer); timer = setTimeout(push, 700); };

function stopCouple() {
  if (unsub) unsub(); unsub = null; ref = null; clearTimeout(timer);
  A.couple = null;
}

function startCouple(id) {
  stopCouple();
  status("Conectando…");
  ref = doc(db, "couples", id);
  unsub = onSnapshot(ref, snap => {
    if (snap.metadata.hasPendingWrites) return;
    if (!snap.exists()) { status("Casal não encontrado."); return; }
    const d = snap.data(), before = JSON.stringify([A.couple && A.couple.members, A.couple && A.couple.profiles]);
    A.couple = { id, members: d.members || [], profiles: d.profiles || {} };
    window.cacheCouple({ ...A.couple, me: A.user.uid });
    const mine = A.couple.profiles[A.user.uid];
    if (mine) { A.profile = { name: mine.name, photo: mine.photo }; localStorage.setItem(PROFILE_KEY, JSON.stringify(A.profile)); }
    let needsPush = true;
    if (d.data) {
      try { needsPush = window.mergeRemote(JSON.parse(d.data)); } catch (e) { status("Dados remotos inválidos"); return; }
    }
    if (needsPush) schedulePush(); else status("Sincronizado ✓ " + hhmm());
    if (before !== JSON.stringify([A.couple.members, A.couple.profiles])) rerender();
  }, err => status("Erro: " + errMsg(err)));
}

async function writeProfile() {
  if (!ref || !A.user) return;
  const p = { name: A.profile.name || "Sem nome", photo: A.profile.photo || "" };
  await updateDoc(ref, { ["profiles." + A.user.uid]: p });
}

const Sync = window.Sync = {
  push: () => { if (ref) schedulePush(); },

  async login() {
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (e) { if (e.code !== "auth/popup-closed-by-user") alert("Não foi possível entrar: " + errMsg(e)); }
  },
  async logout() { stopCouple(); await signOut(auth); },

  async saveProfile(name, photo) {
    if (name !== undefined) A.profile.name = name;
    if (photo !== undefined) A.profile.photo = photo;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(A.profile));
    try { await writeProfile(); } catch (e) { status("Falha ao salvar perfil: " + errMsg(e)); }
    rerender();
  },

  async createCouple() {
    if (!A.profile.name) return alert("Informe seu nome primeiro.");
    const b = crypto.getRandomValues(new Uint8Array(20));
    const id = Array.from(b, x => "abcdefghjkmnpqrstuvwxyz23456789"[x % 31]).join("");
    try {
      await setDoc(doc(db, "couples", id), {
        members: [A.user.uid],
        profiles: { [A.user.uid]: { name: A.profile.name, photo: A.profile.photo || "" } },
        data: JSON.stringify(window.getState()), updated: Date.now()
      });
      await setDoc(doc(db, "users", A.user.uid), { coupleId: id });
      startCouple(id); rerender();
    } catch (e) { alert("Não foi possível criar o casal: " + errMsg(e)); }
  },

  async joinCouple(code) {
    if (!A.profile.name) return alert("Informe seu nome primeiro.");
    if (!/^[a-z0-9]{16,40}$/.test(code)) return alert("Código inválido.");
    try {
      await updateDoc(doc(db, "couples", code), { members: arrayUnion(A.user.uid) });
    } catch (e) { return alert("Não foi possível entrar: código inválido ou casal já completo. (" + errMsg(e) + ")"); }
    try {
      await setDoc(doc(db, "users", A.user.uid), { coupleId: code });
      startCouple(code);
      await writeProfile();
      rerender();
    } catch (e) { alert("Entrou no casal, mas houve falha ao concluir: " + errMsg(e)); }
  },

  async disconnect() {
    stopCouple(); window.cacheCouple(null);
    try { await setDoc(doc(db, "users", A.user.uid), { coupleId: null }); } catch (e) {}
    rerender();
  }
};

if (cfg) {
  const app = initializeApp(cfg);
  auth = getAuth(app); db = getFirestore(app);
  onAuthStateChanged(auth, async user => {
    stopCouple();
    if (!user) { window.cacheCouple(null); A.user = null; A.ready = true; return rerender(); }
    A.user = { uid: user.uid, email: user.email, displayName: user.displayName };
    if (!A.profile.name && user.displayName) A.profile.name = user.displayName.split(" ")[0];
    try {
      const u = await getDoc(doc(db, "users", user.uid));
      if (u.exists() && u.data().coupleId) startCouple(u.data().coupleId);
      else window.cacheCouple(null);
    } catch (e) { status("Erro: " + errMsg(e)); }
    A.ready = true; rerender();
  });
} else A.ready = true;
