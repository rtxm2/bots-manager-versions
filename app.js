// Télécommande : la page ne connaît ni clé ni adresse, tout passe par le pont `bm` (Java sur Android,
// ios/site/bridge.js sur iPhone). `bm.farOnly` : iPhone, joint par Internet seulement.
"use strict";

const $app = document.getElementById("app");

// Tout texte passe par des nœuds texte : le chat Minecraft vient d'autres joueurs.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
}

// ---------------------------------------------------------------- pont

let nextId = 0;
const waiting = new Map();
window.bmDone = (id, result) => { waiting.get(id)?.(result); waiting.delete(id); };
const ask = (run) => new Promise((done) => { const id = String(++nextId); waiting.set(id, done); run(id); });
const rpc = (cmd, args = {}, pc = view) => ask((id) => bm.call(id, pc.id, cmd, JSON.stringify(args)));

function toast(text, bad = false) {
  const t = document.getElementById("toast");
  t.textContent = text; t.className = bad ? "bad" : ""; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.hidden = true), 3500);
}

// ---------------------------------------------------------------- état

const stored = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));

const ui = { tab: stored("tab", "bots"), adding: false };

// Tous les PC appairés sont suivis en même temps ; `view` est celui qui est à l'écran.
const pcs = new Map();
let view = null, frame = null;

const offKey = (id) => (id === "link" ? "unselected" : `unselected:${id}`); // « link » : le PC d'avant la 1.29
const nameKey = (id) => `name:${id}`;
const newPc = (id, real) => ({
  id, real, // le nom Windows du PC ; `given` : celui choisi sur ce téléphone, qui reste ici
  given: stored(nameKey(id), ""),
  get name() { return this.given || this.real || "PC"; },
  off: new Set(stored(offKey(id), [])), // noms des bots décochés (tous cochés par défaut)
  data: null, link: { ok: false, text: () => "Connexion au PC…" },
  chat: [], actions: [], roster: [], pinned: null, cursor: {},
  fresh: false, // a répondu, ou échoué, depuis l'ouverture de l'application
  polling: false, timer: 0,
});

function loadPcs() {
  const known = JSON.parse(bm.pcs());
  for (const [id, pc] of pcs) if (!known.some((k) => k.id === id)) { clearTimeout(pc.timer); pcs.delete(id); }
  for (const { id, name } of known) if (!pcs.has(id)) pcs.set(id, newPc(id, name));
  if (!pcs.has(view?.id)) view = pcs.get(stored("pc", "")) ?? [...pcs.values()][0] ?? null;
}

function show(pc) {
  view = pc;
  keep("pc", pc.id);
  render(true);
  poll();
}

const inGame = (pc) => (pc.link.ok ? pc.data.bots.filter((b) => b.state === "in_game").length : 0);

// À l'ouverture, on arrive sur un PC qui a des bots en jeu. Dès que l'écran est touché, plus rien ne
// change tout seul : un ordre partirait vers un autre PC que celui qu'on regardait.
let touched = false, openedAt = 0;
document.addEventListener("pointerdown", () => (touched = true), true);
function autoPick() {
  // ni sous une question restée ouverte, ni sous un message commencé
  if (!view || touched || ui.adding || document.querySelector(".modal") || frame?.composer.querySelector("input").value) return;
  if (!view.fresh && Date.now() - openedAt < 3000) return; // sa réponse d'abord, il a la priorité
  const score = (pc) => (pc.fresh && pc.link.ok ? 1 + inGame(pc) : 0);
  if (score(view) > 1) return;
  const best = [...pcs.values()].reduce((a, b) => (score(b) > score(a) ? b : a), view);
  if (best !== view) show(best);
}

function opened() {
  touched = false;
  openedAt = Date.now();
  for (const pc of pcs.values()) { pc.fresh = false; poll(pc); }
  setTimeout(autoPick, 3100);
}

const STATES = { offline: "Hors ligne", connecting: "Connexion", authenticating: "Authentification", in_game: "En jeu", dead: "Mort", reconnecting: "Reconnexion", error: "Erreur", elsewhere: "En ligne hors de l'app" };
const botState = (b) => (b.elsewhere ? "elsewhere" : b.state);
const bots = () => view.data?.bots ?? [];
const selected = () => bots().filter((b) => !view.off.has(b.name));
const targets = () => selected().map((b) => b.i);

// `to` : donné quand l'ordre ne vise pas les bots cochés
async function order(cmd, extra = {}, done, to = null) {
  const pc = view;
  if (!to && !(to = targets()).length) return toast("Aucun bot coché", true);
  const r = await rpc(cmd, { targets: to, ...extra }, pc);
  if (!r.ok) return toast(r.error || "Impossible", true);
  if (done) toast(done);
  poll(pc);
}

// les serveurs refusent souvent deux commandes collées : elles partent à 2 secondes d'écart
function refreshWealth() {
  const to = targets(), pc = view;
  if (!to.length) return toast("Aucun bot coché", true);
  const ask = async (what) => {
    const r = await rpc("refresh", { targets: to, what }, pc);
    if (!r.ok) toast(r.error || "Impossible", true);
    return r.ok;
  };
  ask("keys").then((ok) => {
    if (!ok) return;
    toast("Clés, argent et points demandés aux bots en jeu");
    setTimeout(() => ask("money"), 2000);
    setTimeout(() => ask("points"), 4000);
  });
}

async function pin(name, pinned) {
  const pc = view, r = await rpc("pin", { name, pinned }, pc);
  if (!r.ok) return toast(r.error || "Impossible", true);
  pc.pinned = r.data.pinned;
  toast(pinned ? `${name} épinglé en haut` : `${name} n'est plus épinglé`);
  render();
}

// ---------------------------------------------------------------- actualisation

async function poll(pc = view) {
  if (!pc) return;
  clearTimeout(pc.timer);
  if (document.hidden || pcs.get(pc.id) !== pc) return;
  if (pc.polling) return void (pc.timer = setTimeout(poll, 500, pc));
  pc.polling = true;
  try {
    const r = await rpc("state", { ...pc.cursor, roster: pc === view && ui.tab === "players" }, pc);
    if (r.ok) {
      const d = r.data;
      if (pc.cursor.boot !== d.boot) { pc.chat = []; pc.actions = []; pc.cursor = {}; } // PC relancé : ses numéros repartent de zéro
      pc.chat.push(...d.chat); pc.actions.push(...d.actions);
      pc.chat.splice(0, pc.chat.length - 300); pc.actions.splice(0, pc.actions.length - 200);
      pc.cursor = { boot: d.boot, after_chat: pc.chat.at(-1)?.id ?? pc.cursor.after_chat ?? 0, after_action: pc.actions.at(-1)?.id ?? pc.cursor.after_action ?? 0 };
      if (d.roster) { pc.roster = d.roster; pc.serverNames = d.server_names ?? {}; pc.pinned = d.pinned ?? null; } // null : PC trop ancien pour les épingles
      pc.data = d;
      pc.real = r.pc || pc.real;
      pc.link = { ok: true, far: r.via !== "wifi", text: () => `${pc.name} · ${r.via === "wifi" ? "Wi-Fi maison" : "à distance"}` };
    } else {
      pc.link = r.revoked
        ? { ok: false, revoked: true, text: () => `${pc.name} n'autorise plus ce téléphone` }
        : { ok: false, text: () => `${pc.name} injoignable : allumé, avec Bots Manager ouvert ?`, hint: bm.farOnly ? "Vérifier aussi, dans Paramètres sur ce PC : « Aussi en dehors de chez moi » coché, et cet appareil toujours dans « Appareils autorisés »."
            : r.wifiOnly && "Hors de la maison, il faut avoir coché « Aussi en dehors de chez moi » dans Paramètres sur ce PC." };
    }
    pc.fresh = true;
    autoPick();
    pc === view ? render() : renderPcs();
  } finally {
    pc.polling = false;
    // par le relais public, on demande moins souvent ; les PC qui ne sont pas à l'écran aussi
    const wait = !pc.link.ok ? 4000 : pc.link.far ? 3000 : 1500;
    pc.timer = setTimeout(poll, pc === view ? wait : wait * 4, pc);
  }
}
document.addEventListener("visibilitychange", () => (document.hidden ? pcs.forEach((pc) => clearTimeout(pc.timer)) : opened()));

// ---------------------------------------------------------------- appairage

// Une seule fois par PC : les PC déjà appairés restent.
function pairScreen() {
  const code = h("input", { class: "code", maxlength: "30", autocapitalize: "characters", autocomplete: "off", autocorrect: "off", spellcheck: "false", placeholder: bm.farOnly ? "Code à 16 caractères" : "ABCD-EFGH" });
  if (bm.farOnly) code.classList.add("long");
  // un code à distance est deux fois plus long : il doit rester lisible en entier
  code.addEventListener("input", () => code.classList.toggle("long", !!bm.farOnly || code.value.length > 9));
  const host = h("input", { inputmode: "decimal", autocomplete: "off", placeholder: "ex. 192.168.1.42" });
  const status = h("p", { class: "muted" });
  const go = h("button", { class: "btn primary wide", onclick: async () => {
    const far = code.value.replace(/[^a-z0-9]/gi, "").length === 16;
    go.disabled = true; status.className = "muted"; status.textContent = far ? "Contact du PC par Internet…" : "Recherche du PC sur le Wi-Fi…";
    const r = await ask((id) => bm.pair(id, code.value, host.value));
    go.disabled = false;
    if (r.ok) { ui.adding = false; loadPcs(); show(pcs.get(r.pc)); toast("PC ajouté : il restera connecté à ce téléphone"); }
    else { status.className = "bad"; status.textContent = r.error; }
  } }, "Appairer");
  $app.replaceChildren(h("main", { class: "pair" },
    h("div", { class: "logo" }),
    h("h1", {}, pcs.size ? "Ajouter un PC" : "Bots Manager"),
    h("p", {}, `Sur le PC : Paramètres → cocher « Piloter les bots depuis mon téléphone » → ${bm.farOnly ? "« Appairer à distance ou un iPhone »" : "« Appairer un téléphone »"}.`),
    h("p", { class: "muted" }, "Téléphone qui héberge : saisir le code affiché par « Bots Manager Hôte »."),
    bm.farOnly && h("p", { class: "muted" }, "Puis saisir ici le code affiché (on peut le coller). C'est à faire une seule fois par PC."),
    !bm.farOnly && h("p", { class: "muted" }, "Puis saisir ici le code affiché (même Wi-Fi que le PC). C'est à faire une seule fois par PC."),
    !bm.farOnly && h("p", { class: "muted" }, "PC sur un autre réseau ? Choisir « Appairer à distance » sur le PC et saisir le code long (on peut le coller)."),
    code, go, pcs.size > 0 && h("button", { class: "btn wide", onclick: () => { ui.adding = false; render(); } }, "Annuler"), status,
    bm.farOnly ? h("p", { class: "muted small" }, `Version ${bm.version}`)
      : h("details", {}, h("summary", {}, "Le PC n'est pas trouvé ?"), h("p", { class: "muted" }, "Saisir son adresse, affichée dans Paramètres sur le PC :"), host)));
}

// ---------------------------------------------------------------- téléphone qui héberge

// Un téléphone hôte n'a pas d'interface pour ses comptes : tout se règle d'ici.
function hostPanel() {
  const pc = view;
  const box = h("div", { class: "modal sheet" });
  const body = h("div", {});
  const note = h("p", { class: "muted small" });
  const say = (text, bad = false) => { note.className = bad ? "bad small" : "muted small"; note.textContent = text; };
  const send = async (cmd, args) => {
    const r = await rpc(cmd, args, pc);
    if (!r.ok) { say(r.error || "Impossible", true); return null; }
    poll(pc);
    return r.data;
  };
  const server = h("input", { autocomplete: "off", autocapitalize: "off", spellcheck: "false", value: pc.data?.server ?? "", "aria-label": "Adresse du serveur" });
  const name = h("input", { maxlength: "16", autocomplete: "off", autocapitalize: "off", spellcheck: "false", placeholder: "Pseudo" });
  const password = h("input", { type: "password", autocomplete: "off", placeholder: "Mot de passe du serveur" });
  const accounts = h("div", {});
  const list = () => accounts.replaceChildren(...(pc.data?.bots ?? []).map((b) => h("div", { class: "line account" }, h("strong", {}, b.name),
    h("button", { class: "ghost", onclick: () => confirmBox(`Retirer ${b.name} de ce téléphone ?`, "Retirer", async () => {
      if (await send("host_remove_account", { index: b.i, name: b.name })) { await poll(pc); say(`${b.name} retiré`); setTimeout(list, 600); }
    }) }, "Retirer"))));

  // la sauvegarde du PC contient tous les comptes : seuls ceux cochés partent sur ce téléphone
  const picked = h("div", {});
  const file = h("input", { type: "file", accept: ".json,application/json" });
  file.addEventListener("change", async () => {
    let backup;
    try { backup = JSON.parse((await file.files[0].text()).replace(/^\uFEFF/, "")); } catch { backup = null; }
    if (backup?.horizon_manager !== "sauvegarde") return say("Ce n'est pas une sauvegarde de Bots Manager", true);
    const boxes = (backup.bots ?? []).filter((b) => !b.microsoft).map((b) => [b, h("input", { type: "checkbox" })]);
    picked.replaceChildren(
      h("p", { class: "muted small" }, "Coche les comptes à mettre sur ce téléphone. Ses comptes et séquences actuels seront remplacés."),
      ...boxes.map(([b, check]) => h("label", { class: "line account" }, check, h("strong", {}, b.name))),
      h("button", { class: "btn primary wide", onclick: async () => {
        const bots = boxes.filter(([, check]) => check.checked).map(([b]) => b);
        if (!bots.length) return say("Aucun compte coché", true);
        // sans les comptes inscrits des autres bots
        const done = await send("host_import", { text: JSON.stringify({ ...backup, bots }) });
        if (done) { picked.replaceChildren(); file.value = ""; say(`${done.bots} compte(s) et ${done.sequences} séquence(s) sur le téléphone`); setTimeout(list, 1500); }
      } }, "Envoyer sur le téléphone"));
  });
  const code = h("p", { class: "paircode" });
  body.append(
    h("h2", {}, "Téléphone qui héberge"),
    h("h2", {}, "Depuis la sauvegarde du PC"),
    h("p", { class: "muted small" }, "Sur le PC : « Comptes et bots », exporter les bots et séquences, puis choisir le fichier ici."),
    file, picked,
    h("h2", {}, "Serveur"), server,
    h("button", { class: "btn wide", onclick: async () => { if (await send("host_set_server", { server: server.value })) say("Serveur enregistré"); } }, "Enregistrer le serveur"),
    h("h2", {}, "Comptes"), accounts, name, password,
    h("button", { class: "btn wide", onclick: async () => {
      if (await send("host_add_account", { name: name.value.trim(), password: password.value })) {
        say(`${name.value.trim()} ajouté`); name.value = password.value = ""; setTimeout(list, 600);
      }
    } }, "Ajouter le compte"),
    h("h2", {}, "Un autre appareil pour toi"),
    h("button", { class: "btn wide", onclick: async () => { const r = await send("host_new_code", {}); if (r) { code.textContent = r.code; say("Saisis ce code sur l'autre appareil (valable 24 h)."); } } }, "Obtenir un code"),
    code);
  box.append(h("div", {}, body, note, h("button", { class: "btn primary wide", onclick: () => box.remove() }, "Fermer")));
  list();
  document.body.append(box);
}

// ---------------------------------------------------------------- écrans

function money(cents) {
  const v = cents / 100;
  const short = (x, unit) => `${x.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ${unit}$`;
  return v >= 1e9 ? short(v / 1e9, "G") : v >= 1e6 ? short(v / 1e6, "M") : v >= 1e3 ? short(v / 1e3, "k") : short(v, "");
}

// Potion d'un bot d'après sa dernière réponse à /points ; `now` : l'heure du PC, qui a daté la fin de la potion.
function potionLeft(k, now) {
  if (k?.points == null && !k?.booster) return "—";
  const min = k.booster ? Math.ceil((k.booster.ends_at * 1000 - now) / 60000) : 0;
  if (min <= 0) return "aucune";
  return `${k.booster.power_x10 / 10}x · ${min >= 60 ? `${Math.floor(min / 60)}h ` : ""}${min % 60}m`;
}

function botRow(b) {
  const k = b.keys ?? {};
  const facts = [
    k.money_cents != null && money(k.money_cents),
    k.points != null && `${k.points} pts`,
    (k.gold != null || k.normal != null) && `Gold ${k.gold ?? "?"} · Normal ${k.normal ?? "?"}${k.special ? ` · Special ${k.special}` : ""}`,
    b.pos && b.state === "in_game" && b.pos.join(" "),
  ].filter(Boolean);
  const wait = b.connect_at ? Math.max(0, Math.round((b.connect_at - view.data.now) / 1000)) : null;
  const s = botState(b);
  return h("label", { class: `bot ${s}` },
    h("input", { type: "checkbox", checked: !view.off.has(b.name), onchange: (e) => { e.target.checked ? view.off.delete(b.name) : view.off.add(b.name); keep(offKey(view.id), [...view.off]); render(); } }),
    h("span", { class: "who" },
      h("span", { class: "line" }, h("strong", {}, b.name), h("span", { class: "state" }, wait ? `dans ${wait} s` : STATES[s] ?? s)),
      b.sequence && h("span", { class: "seq" }, `▶ ${b.sequence.replace(/ \(boucle sur les bots\)$/, "")}`),
      facts.length > 0 && h("span", { class: "muted small" }, facts.join("  ·  ")),
      b.error && h("span", { class: "bad small" }, b.error)));
}

function selection() {
  const all = bots(), n = selected().length;
  const only = (names) => { view.off = new Set(all.map((b) => b.name).filter((x) => !names.has(x))); keep(offKey(view.id), [...view.off]); render(); };
  return h("div", { class: "chips" },
    h("button", { class: "chip", onclick: () => only(new Set(all.map((b) => b.name))) }, "Tous"),
    h("button", { class: "chip", onclick: () => only(new Set()) }, "Aucun"),
    Object.entries(view.data?.groups ?? {}).map(([name, members]) => h("button", { class: "chip", onclick: () => only(new Set(all.filter((b) => members.includes(b.i)).map((b) => b.name))) }, name)),
    h("span", { class: "muted small count" }, `${n} / ${all.length} cochés`));
}

// Comme sur le PC : une séquence à icône potion (ou du dossier « Boosters ») est rangée dans « Potions ».
const isPotion = (q) => q.icon === "🧪" || q.folder === "Boosters" || !!q.folder?.startsWith("Boosters/");

const runningSequences = () => new Set(bots().map((b) => b.sequence).filter(Boolean).concat(view.data.conductor ?? []));

function seqButton(q, running, question, yes) {
  return h("button", { class: `seqbtn ${running.has(q.name) ? "running" : ""}`, onclick: () => {
    const n = targets().length;
    if (!n && !q.orchestra) return toast("Aucun bot coché", true);
    // une séquence peut dépenser ou envoyer de l'argent : toujours confirmer
    // `orchestra` : elle choisit elle-même ses bots, les cases cochées ne comptent pas
    confirmBox(question(q.orchestra ? "" : ` sur ${n} bot(s)`) + (q.orchestra ? " Cette séquence choisit elle-même ses bots." : ""), yes,
      () => order("run_sequence", { name: q.name }, "Séquence lancée", q.orchestra ? [] : null));
  } }, h("span", {}, q.icon || (isPotion(q) ? "🧪" : "▶")), h("span", {}, q.name));
}

// une séquence qui choisit ses bots en fait jouer d'autres que les cochés : l'arrêt vise alors tout le monde
const stopButton = () => h("button", { class: "btn danger wide", onclick: () => order("stop_sequences", {}, "Arrêt demandé", view.data.conductor ? bots().map((b) => b.i) : null) },
  view.data.conductor ? "■ Arrêter les séquences de tous les bots" : "■ Arrêter les séquences des bots cochés");

const PAGES = {
  bots() {
    const d = view.data, online = bots().filter((b) => b.state === "in_game").length;
    return [d.host && h("button", { class: "btn wide", onclick: hostPanel }, "⚙ Comptes et serveur de ce téléphone"),
      d.host && !d.wifi && h("p", { class: "bad small" }, "Le téléphone qui héberge n'est pas sur le Wi-Fi : les bots sont arrêtés."),
      selection(),
      h("p", { class: "muted small" }, `${online} en jeu · ${d.server}${d.profile ? ` · profil ${d.profile}` : ""}${d.demo ? " · mode démo" : ""}${d.hidden ? ` · ${d.hidden} bot(s) d'autres profils masqué(s)` : ""}`),
      bots().map(botRow),
      !bots().length && h("p", { class: "muted" }, d.host ? "Aucun compte : ajoute-les avec le bouton ci-dessus." : "Aucun bot sur le PC.")];
  },
  wealth() {
    const list = selected().filter((b) => b.state !== "offline" && b.state !== "error"); // argent : les bots en ligne seulement
    const value = (n) => (n == null ? "—" : String(n));
    const money = (c) => (c == null ? "—" : `${(c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`);
    const sum = (f) => (list.some((b) => b.keys?.[f] != null) ? list.reduce((a, b) => a + (b.keys?.[f] ?? 0), 0) : null);
    const columns = [["normal", "Normal"], ["special", "Special"], ["gold", "Gold"], ["points", "Points"]];
    const cells = (k) => columns.map(([f, label]) => h("div", {}, h("b", {}, value(k(f))), h("span", { class: "muted" }, label)));
    return [selection(),
      h("button", { class: "btn wide", onclick: refreshWealth }, "↻ Actualiser (/keys, /money et /points)"),
      h("div", { class: "card total" }, h("div", { class: "line" }, h("strong", {}, `Total (${list.length} bot(s))`), h("strong", { class: "cash" }, money(sum("money_cents")))),
        h("div", { class: "cells" }, cells(sum))),
      !list.length && h("p", { class: "muted" }, "Aucun bot en ligne."),
      list.map((b) => h("div", { class: "card" }, h("div", { class: "line" }, h("strong", {}, b.name), h("span", { class: "cash" }, money(b.keys?.money_cents))),
        h("div", { class: "cells" }, cells((f) => b.keys?.[f])),
        h("div", { class: "line potion" }, h("span", { class: "muted" }, "Potion restante"), h("strong", {}, potionLeft(b.keys, view.data.now))))),
      h("p", { class: "muted small" }, "Clés, argent et points tels que le serveur les a répondus aux bots. « — » : pas encore demandé, ou pas de réponse.")];
  },
  potions() {
    const list = view.data.sequences.filter(isPotion), running = runningSequences();
    return [selection(), stopButton(),
      list.map((q) => seqButton(q, running, (on) => `Acheter « ${q.name} »${on} ? Chaque bot dépense ses points.`, "Acheter et boire")),
      !list.length && h("p", { class: "muted" }, "Aucune potion : sur le PC, donne l'icône 🧪 à une séquence d'achat."),
      list.length > 0 && h("p", { class: "muted small" }, "Le temps de potion restant est dans l'onglet « Argent ».")];
  },
  sequences() {
    const d = view.data, running = runningSequences(), others = d.sequences.filter((q) => !isPotion(q));
    const folders = Map.groupBy ? Map.groupBy(others, (q) => q.folder) : others.reduce((m, q) => m.set(q.folder, [...(m.get(q.folder) ?? []), q]), new Map());
    return [selection(), stopButton(),
      [...folders].sort(([a], [b]) => a.localeCompare(b)).map(([folder, list]) => [
        folder && h("h2", {}, folder),
        list.map((q) => seqButton(q, running, (on) => `Lancer « ${q.name} »${on} ?`, "Lancer"))]),
      !others.length && h("p", { class: "muted" }, "Aucune séquence sur le PC.")];
  },
  chat() {
    const d = view.data;
    const who = (c) => (c.count > 1 ? `[${c.count} bots]` : `[${bots().find((b) => b.i === c.bots[0])?.name ?? "?"}]`);
    return [selection(),
      h("div", { class: "log", id: "log" }, view.chat.map((c) => h("p", { class: c.mine ? "mine" : "" }, h("span", { class: "muted" }, who(c) + " "), c.text))),
      h("div", { class: "chips scroll" }, d.shortcuts.map((s) => h("button", { class: "chip", onclick: () => order("chat", { text: s.text }) }, s.label)))];
  },
  journal() {
    const name = (i) => bots().find((b) => b.i === i)?.name ?? "";
    return [h("div", { class: "log", id: "log" }, view.actions.map((a) => h("p", { class: a.level },
      h("span", { class: "muted" }, `${new Date(a.at).toLocaleTimeString("fr-FR")} ${name(a.bot)} `), a.what, a.detail && h("span", { class: "muted" }, ` — ${a.detail}`)))),
      !view.actions.length && h("p", { class: "muted" }, "Les étapes des séquences apparaîtront ici.")];
  },
  players() {
    const colour = (c) => (c == null ? null : `color:#${c.toString(16).padStart(6, "0")}`);
    const list = [...view.roster].sort((a, b) => (a.order ?? "￿").localeCompare(b.order ?? "￿") || a.name.localeCompare(b.name));
    const low = (s) => s.toLowerCase(), pins = view.pinned ?? [], live = view.data.live ?? list.length > 0;
    const isPinned = new Set(pins.map(low)), here = new Set(list.map((p) => low(p.name)));
    // Plusieurs serveurs (ou un autre que celui choisi sur le PC) : un titre coloré par serveur, et son nom sur les épinglés.
    const same = (a, b) => low(a ?? "").replace(/:25565$/, "") === low(b ?? "").replace(/:25565$/, "");
    const first = view.data.server, places = [...new Set(list.map((p) => p.server).filter(Boolean))].sort();
    const title = (s) => view.serverNames?.[s] ?? s;
    const name = (s) => (places.some((o) => o !== s && title(o) === title(s)) ? s : title(s));
    const tint = new Map(places.map((s, i) => [s, `--server:${SERVER_COLORS[i % SERVER_COLORS.length]}`]));
    const named = places.length > 1 || places.some((s) => !same(s, first));
    const row = (p, away = false) => {
      const on = isPinned.has(low(p.name));
      return h("div", { class: `player${away ? " away" : on ? " here" : ""}` },
        on && h("span", { class: "presence" }),
        h("span", { class: "name" }, p.parts.map((x) => h("span", { style: colour(x.color) }, x.text))),
        on && !away && named && h("span", { class: "server-tag", style: tint.get(p.server) }, name(p.server)),
        away && h("span", { class: "small" }, live ? "hors ligne" : "statut inconnu"),
        view.pinned && h("button", { class: `pin${on ? " on" : ""}`, "aria-label": `${on ? "Retirer l'épingle de" : "Épingler"} ${p.name}`, "aria-pressed": String(on), onclick: () => pin(p.name, !on) }, "📌"));
    };
    // les épinglés d'abord : ceux qui sont en ligne, puis les absents, grisés
    const top = list.filter((p) => isPinned.has(low(p.name))), others = list.filter((p) => !isPinned.has(low(p.name)));
    const away = pins.filter((n) => !here.has(low(n))).sort((a, b) => a.localeCompare(b)).map((name) => ({ name, parts: [{ text: name, color: null }] }));
    return [
      pins.length > 0 && [h("h2", {}, live ? `Épinglés · ${new Set(top.map((p) => low(p.name))).size} en ligne sur ${pins.length}` : `Épinglés (${pins.length})`), top.map((p) => row(p)), away.map((p) => row(p, true))],
      named ? [...places].sort((a, b) => same(b, first) - same(a, first)).flatMap((s) => {
        const there = others.filter((p) => p.server === s);
        return [h("h2", { class: "server", style: tint.get(s) }, `${name(s)} (${there.length})`), ...there.map((p) => row(p))];
      }) : [h("h2", {}, `En ligne (${others.length})`), ...others.map((p) => row(p))],
      !live && h("p", { class: "muted" }, "Il faut au moins un bot en jeu pour voir les joueurs du serveur.")];
  },
};

const SERVER_COLORS = ["#6cabff", "#ff9f43", "#b58cff", "#2dd4bf", "#ff7eb6", "#d4e157"]; // comme sur le PC

const TABS = [["bots", "Bots"], ["wealth", "Argent"], ["potions", "Potions"], ["sequences", "Séquences"], ["chat", "Chat"], ["journal", "Journal"], ["players", "Joueurs"]];

function confirmBox(text, yes, run) {
  const box = h("div", { class: "modal" }, h("div", {}, h("p", {}, text),
    h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => box.remove() }, "Annuler"),
      h("button", { class: "btn primary", onclick: () => { box.remove(); run(); } }, yes))));
  document.body.append(box);
}

// Le nom choisi ne sert qu'à l'affichage sur ce téléphone ; vide, le PC reprend le sien.
function renamePc() {
  const pc = view;
  const input = h("input", { maxlength: "40", autocomplete: "off", spellcheck: "false", enterkeyhint: "done", placeholder: pc.real || "PC", "aria-label": "Nom du PC", value: pc.name });
  const box = h("div", { class: "modal" }, h("div", {}, h("p", {}, "Nom de ce PC sur ce téléphone :"),
    h("form", { onsubmit: (e) => {
      e.preventDefault();
      const name = input.value.trim();
      pc.given = name === pc.real ? "" : name;
      pc.given ? keep(nameKey(pc.id), pc.given) : localStorage.removeItem(nameKey(pc.id));
      box.remove(); render(); toast(`PC renommé : ${pc.name}`);
    } }, input, h("p", { class: "muted small" }, `Laisser vide pour reprendre son nom d'origine${pc.real ? ` (${pc.real})` : ""}.`),
      h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: () => box.remove() }, "Annuler"), h("button", { class: "btn primary" }, "Enregistrer")))));
  document.body.append(box);
  input.select();
}

function addPc() {
  ui.adding = true;
  frame = null;
  pairScreen();
}

function forget() {
  const pc = view;
  confirmBox(`Oublier ${pc.name} ? Il faudra refaire l'appairage avec ce PC.`, "Oublier", async () => {
    if (pc.link.ok) await rpc("unpair", {}, pc);
    bm.forget(pc.id); localStorage.removeItem(offKey(pc.id)); localStorage.removeItem(nameKey(pc.id)); loadPcs(); view ? show(view) : render();
  });
}

// Le cadre est construit une fois : le champ de saisie garde son texte et le clavier reste ouvert.
function buildFrame() {
  const input = h("input", { placeholder: "Message ou /commande", autocomplete: "off", autocapitalize: "off", enterkeyhint: "send" });
  const send = async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const to = targets(), pc = view;
    if (!to.length) return toast("Aucun bot coché", true);
    // à distance, la réponse met plus d'une seconde : un second appui n'envoie pas deux fois la même commande
    go.disabled = true;
    try {
      const r = await rpc("chat", { targets: to, text }, pc);
      if (!r.ok) return toast(r.error || "Impossible", true);
      if (input.value.trim() === text) input.value = ""; // sinon, le message suivant est déjà commencé
      poll(pc);
    } finally { go.disabled = false; }
  };
  const go = h("button", { class: "btn primary" }, "Envoyer");
  const f = {
    status: h("div", { class: "status" }),
    pcs: h("div", { class: "chips pcs" }),
    page: h("section", {}),
    composer: h("form", { class: "composer", onsubmit: send }, input, go),
    bar: h("div", { class: "bar" },
      h("button", { class: "btn primary", onclick: () => order("connect", {}, "Connexion demandée") }, "Connecter"),
      h("button", { class: "btn danger", onclick: () => order("disconnect", {}, "Déconnexion demandée") }, "Déconnecter")),
    tabs: h("nav", {}, TABS.map(([id, label]) => h("button", { "data-tab": id, onclick: () => { ui.tab = id; keep("tab", id); render(true); poll(); } }, label))),
  };
  $app.replaceChildren(h("header", {}, f.status, h("div", { class: "tools" }, h("button", { class: "ghost", onclick: addPc }, "+ PC"), h("button", { class: "ghost pencil", "aria-label": "Renommer ce PC", onclick: renamePc }), h("button", { class: "ghost", onclick: forget }, "Oublier"))), f.pcs, f.page, f.composer, f.bar, f.tabs);
  return f;
}

// La rangée des PC, dès qu'il y en a deux. Refaite seulement si elle change : un appui ne se perd pas.
function renderPcs() {
  if (!frame) return;
  const all = [...pcs.values()].map((pc) => {
    const n = inGame(pc);
    return { pc, name: pc.name, on: pc.link.ok, active: pc === view, text: pc.link.ok ? (n ? `${n} en jeu` : "aucun en jeu") : pc.link.revoked ? "à réappairer" : pc.fresh ? "injoignable" : "…" };
  });
  const key = JSON.stringify(all.map(({ pc, ...shown }) => [pc.id, shown]));
  if (frame.pcs.dataset.key === key) return;
  frame.pcs.dataset.key = key;
  frame.pcs.hidden = all.length < 2;
  frame.pcs.replaceChildren(...all.map(({ pc, name, on, active, text }) => h("button", { class: `chip${active ? " active" : ""}`, "aria-pressed": String(active), onclick: () => show(pc) },
    h("span", { class: `dot ${on ? "on" : "off"}` }), h("strong", {}, name), h("span", { class: "muted" }, text))));
}

function render(changedTab = false) {
  if (ui.adding) return;
  if (!view) { frame = null; pairScreen(); return; }
  if (!frame?.page.isConnected) frame = buildFrame();
  frame.status.replaceChildren(h("span", { class: `dot ${view.link.ok ? "on" : "off"}` }), view.link.text());
  renderPcs();
  frame.composer.hidden = ui.tab !== "chat";
  frame.bar.hidden = ui.tab !== "bots";
  frame.tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.tab === ui.tab));
  const log = frame.page.querySelector("#log");
  const stick = changedTab || !log || frame.page.scrollHeight - frame.page.scrollTop - frame.page.clientHeight < 60;
  const top = frame.page.scrollTop, strip = frame.page.querySelector(".chips.scroll")?.scrollLeft ?? 0;
  frame.page.classList.toggle("stale", !view.link.ok);
  frame.page.replaceChildren(...(view.data ? PAGES[ui.tab]().flat(3).filter(Boolean) : [h("p", { class: "muted" }, view.link.text())]));
  if (view.link.hint) frame.page.prepend(h("p", { class: "muted small" }, view.link.hint));
  if (view.link.revoked) frame.page.prepend(h("button", { class: "btn primary wide repair", onclick: addPc }, "Refaire l'appairage"));
  const isLog = ui.tab === "chat" || ui.tab === "journal";
  const chips = frame.page.querySelector(".chips.scroll");
  if (chips) chips.scrollLeft = strip; // la rangée de raccourcis reste où on l'a fait défiler
  frame.page.scrollTop = changedTab && !isLog ? 0 : isLog && stick ? frame.page.scrollHeight : top;
}

loadPcs();
render();
opened();
