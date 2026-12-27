// À chaque ouverture : cherche la dernière version, l'installe si besoin, puis ouvre l'application.
"use strict";
(() => {
  const CHECK_LIMIT = 4000;    // réseau lent : la version installée s'ouvre sans attendre plus
  const DOWNLOAD_LIMIT = 30000;
  const $ = (id) => document.getElementById(id);
  const say = (text) => ($("splash-line").textContent = text);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const within = (ms, work) => Promise.race([work, wait(ms)]);

  /** `true` une fois le téléchargement complet et vérifié, `false` s'il a échoué. */
  const downloaded = (worker) => new Promise((done) => {
    const look = () => {
      if (worker.state === "redundant") done(false);
      else if (worker.state !== "installing" && worker.state !== "parsed") done(true);
    };
    worker.addEventListener("statechange", look);
    look();
  });

  /** La version plus récente en cours de téléchargement ou prête, sinon rien. */
  async function newer(registration) {
    try { await registration.update(); } catch { /* sans Internet */ }
    return registration.installing ?? registration.waiting;
  }

  function apply(worker) {
    const reload = () => location.reload();
    sessionStorage.setItem("updated", "1");
    navigator.serviceWorker.addEventListener("controllerchange", reload, { once: true });
    worker.postMessage("apply");
    setTimeout(reload, 5000);
  }

  function offer(worker) {
    $("update").hidden = false;
    $("update").querySelector("button").onclick = () => apply(worker);
  }

  // L'iPhone garde l'application en mémoire des jours : au retour, on cherche aussi. Elle ne se recharge
  // seule que si l'écran n'a pas encore été touché et que rien n'est commencé ; sinon, elle propose.
  function watch(registration) {
    let touched = false, last = Date.now();
    document.addEventListener("pointerdown", () => (touched = true), true);
    const started = () => touched || document.querySelector(".modal, .pair") || [...document.querySelectorAll("input:not([type])")].some((i) => i.value);
    document.addEventListener("visibilitychange", async () => {
      if (document.hidden) return;
      touched = false;
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      const worker = await newer(registration);
      if (worker && await downloaded(worker)) started() || Date.now() - last > CHECK_LIMIT ? offer(worker) : apply(worker);
    });
  }

  async function open() {
    say("Ouverture…");
    await bm.ready;
    const script = document.createElement("script");
    script.src = "app.js";
    await new Promise((done, failed) => { script.onload = done; script.onerror = failed; document.body.append(script); });
    $("splash").hidden = true;
    if (sessionStorage.getItem("updated")) {
      sessionStorage.removeItem("updated");
      toast(`Bots Manager est à jour : version ${bm.version}`);
    }
  }

  // Appairer dans l'onglet Safari ne servirait à rien : l'application de l'écran d'accueil a sa propre
  // mémoire, et Safari efface celle d'un site qu'on n'a pas ouvert depuis 7 jours.
  function installPage() {
    const el = (tag, text = "", ...kids) => { const e = document.createElement(tag); e.append(text.replaceAll("« ", "«\u00a0").replaceAll(" »", "\u00a0»"), ...kids); return e; };
    const page = el("main", "",
      Object.assign(el("div"), { className: "logo" }),
      el("h1", "Bots Manager"),
      el("p", "Installe la télécommande sur cet iPhone, en trois gestes :"),
      el("ol", "",
        el("li", "", el("span", "Dans Safari, touche « Partager » (le carré avec une flèche). S'il n'est pas visible, il est dans « ••• ».")),
        el("li", "", el("span", "Choisis « Sur l'écran d'accueil » (parfois dans « En voir plus »), puis « Ajouter ».")),
        el("li", "", el("span", "Ferme Safari et ouvre l'icône « Bots Manager »."))),
      Object.assign(el("p", "C'est à faire une seule fois : l'application se met ensuite à jour toute seule, à chaque ouverture."), { className: "muted" }));
    page.className = "pair install";
    $("app").replaceChildren(page);
    $("splash").hidden = true;
  }

  // Clavier ouvert : Safari ne réduit pas la page, il la pousse. On la ramène à la partie visible.
  function followKeyboard() {
    const v = window.visualViewport;
    const fit = () => {
      const open = window.innerHeight - v.height > 120;
      document.body.classList.toggle("keyboard", open);
      if (open) { document.documentElement.style.setProperty("--visible", `${v.height}px`); window.scrollTo(0, 0); }
      else document.documentElement.style.removeProperty("--visible");
    };
    v?.addEventListener("resize", fit);
  }

  async function main() {
    if (window.top !== window.self) return; // jamais affichée dans la page de quelqu'un d'autre
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
    followKeyboard();
    let registration = null;
    try {
      const known = navigator.serviceWorker.controller;
      registration = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
      if (known) {
        say("Recherche de mises à jour…");
        const worker = await within(CHECK_LIMIT, newer(registration));
        if (worker) {
          say("Installation de la nouvelle version…");
          if (await within(DOWNLOAD_LIMIT, downloaded(worker))) return apply(worker);
        }
      }
    } catch { /* sans Internet, ou navigation privée : on ouvre ce qu'on a */ }
    if (apple && !installed) return installPage();
    await open();
    if (registration) watch(registration);
  }

  main().catch((e) => say(`Bots Manager n'a pas pu s'ouvrir (${e?.message ?? "fichier manquant"}). Ferme-le et rouvre-le.`));
})();
