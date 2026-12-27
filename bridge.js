// Le pont `bm` de app.js, sur iPhone : ce que Links.java, Link.java, Relay.java et Crypto.java font sur
// Android. Même protocole (crates/hm-remote), mais par le relais seulement : une page https n'a pas le
// droit de parler directement à un PC du réseau de la maison.
"use strict";
(() => {
  /** Les relais annoncés par le PC, et leur adresse pour une page web. */
  const RELAYS = {
    "mqtts://broker.emqx.io:8883": "wss://broker.emqx.io:8084/mqtt",
    "mqtts://broker.hivemq.com:8883": "wss://mqtt-dashboard.com:8884/mqtt", // le même relais : sous son autre nom, le moteur de Safari échoue
  };
  const CONNECT_TIMEOUT = 6000, ANSWER_TIMEOUT = 6000, PAIR_TIMEOUT = 8000, IDLE_LIMIT = 20_000, SECOND_RELAY_AFTER = 2500, MAX_MESSAGE = 4_000_000;

  const utf8 = new TextEncoder(), text = new TextDecoder();
  const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const join = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  };
  const failure = (error) => ({ ok: false, error });

  // ---------------------------------------------------------------- chiffrement : nonce (12 octets) puis AES-256-GCM

  // clé non extractible : la page peut s'en servir, jamais la relire
  const aesKey = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

  async function derive(code, salt) {
    const base = await crypto.subtle.importKey("raw", utf8.encode(code), "PBKDF2", false, ["deriveBits"]);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: utf8.encode(salt), iterations: 100_000 }, base, 256));
  }
  async function seal(key, aad, value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8.encode(aad) }, key, utf8.encode(JSON.stringify(value)))));
  }
  /** `null` : le message ne vient pas de notre PC, ou ne répond pas à cette demande. */
  async function unseal(key, aad, message) {
    try {
      return JSON.parse(text.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: message.subarray(0, 12), additionalData: utf8.encode(aad) }, key, message.subarray(12))));
    } catch { return null; }
  }

  // ---------------------------------------------------------------- relais (MQTT 3.1.1 dans une WebSocket)

  const field = (s) => { const b = utf8.encode(s); return join([b.length >> 8, b.length & 255], b); };
  function packet(kind, body) {
    const head = [kind];
    let n = body.length;
    do { const b = n % 128; n = Math.floor(n / 128); head.push(n > 0 ? b | 128 : b); } while (n > 0);
    return join(head, body);
  }

  /** Une liaison à un relais, abonnée aux réponses d'un seul nom. */
  class Relay {
    constructor(url, topic) {
      this.topic = topic;
      this.asks = new Set();
      this.stale = false;
      this.lastUse = Date.now();
      this.buffer = new Uint8Array(0);
      this.socket = new WebSocket(RELAYS[url], "mqtt");
      this.socket.binaryType = "arraybuffer";
      this.ready = new Promise((done, failed) => {
        const timer = setTimeout(() => failed(new Error("délai dépassé")), CONNECT_TIMEOUT);
        this.onReady = () => { clearTimeout(timer); done(); };
        this.onLost = () => { clearTimeout(timer); failed(new Error("relais injoignable")); };
      });
      this.ready.catch(() => this.close());
      this.socket.onopen = () => this.send(0x10, join(field("MQTT"), [4, 2, 0, 30], field(`bm${hex(crypto.getRandomValues(new Uint8Array(10)))}`)));
      this.socket.onmessage = (e) => this.receive(new Uint8Array(e.data));
      this.socket.onclose = this.socket.onerror = () => this.close();
    }

    get usable() { return !this.stale && this.socket.readyState <= 1 && Date.now() - this.lastUse < IDLE_LIMIT; }

    send(kind, body) { this.socket.send(packet(kind, body)); }

    close() {
      this.stale = true;
      this.onLost();
      for (const ask of this.asks) ask.end(null);
      if (this.socket.readyState <= 1) this.socket.close();
    }

    /** Plus de nouvelle demande ici ; les réponses attendues peuvent encore arriver. */
    retire() {
      this.stale = true;
      if (!this.asks.size) this.close();
    }

    receive(bytes) {
      this.buffer = join(this.buffer, bytes);
      for (;;) {
        let length = 0, at = 1, b = 128;
        for (let shift = 0; b & 128; shift += 7) {
          if (shift > 21) return this.close();
          if (at >= this.buffer.length) return;
          b = this.buffer[at++];
          length |= (b & 127) << shift;
        }
        if (length > MAX_MESSAGE) return this.close();
        if (this.buffer.length < at + length) return;
        const kind = this.buffer[0] >> 4, body = this.buffer.slice(at, at + length);
        this.buffer = this.buffer.slice(at + length);
        if (kind === 2) body[1] === 0 ? this.send(0x82, join([0, 1], field(`bm1/${this.topic}/r`), [0])) : this.close();
        else if (kind === 9) body[2] === 0x80 ? this.close() : this.onReady();
        else if (kind === 3 && body.length > 2) this.deliver(body.subarray(2 + (body[0] << 8 | body[1])));
      }
    }

    async deliver(answer) {
      for (const ask of [...this.asks]) {
        const got = await ask.read(answer);
        if (got) { this.lastUse = Date.now(); ask.end(got); return; }
      }
    }

    /** `read` reconnaît la réponse à NOTRE demande. `sent` : elle a pu atteindre le PC, un ordre ne doit pas partir deux fois. */
    async ask(body, timeout, read) {
      try { await this.ready; } catch { return { got: null, sent: false }; }
      if (this.socket.readyState !== 1) return { got: null, sent: false };
      const got = await new Promise((done) => {
        const ask = { read, end: (value) => { clearTimeout(timer); this.asks.delete(ask); done(value); } };
        const timer = setTimeout(() => { this.stale = true; ask.end(null); }, timeout); // restée muette : probablement morte
        this.asks.add(ask);
        this.send(0x30, join(field(`bm1/${this.topic}/q`), body));
      });
      if (this.stale) this.retire();
      return { got, sent: true };
    }
  }

  // ---------------------------------------------------------------- PC appairés

  let base = null;
  const done = (request) => new Promise((ok, failed) => { request.onsuccess = () => ok(request.result); request.onerror = () => failed(request.error); });
  const store = (mode) => base.transaction("pcs", mode).objectStore("pcs");

  const pcs = new Map();

  class Link {
    constructor(kept) {
      this.kept = kept; // { id, at, name, pcId, device, key, topic, relays, last, offset }
      this.open = new Map();
    }

    save() { return done(store("readwrite").put(this.kept)); }

    remember(net) {
      const k = this.kept, before = JSON.stringify([k.relays, k.pcId, k.name]);
      if (Array.isArray(net.relays)) k.relays = net.relays.filter((r) => Object.hasOwn(RELAYS, r));
      k.pcId = net.id || k.pcId;
      k.name = net.pc || k.name;
      return JSON.stringify([k.relays, k.pcId, k.name]) !== before;
    }

    close() { for (const relay of this.open.values()) relay.close(); this.open.clear(); }
    retire() { for (const relay of this.open.values()) relay.retire(); this.open.clear(); }

    relay(url) {
      let relay = this.open.get(url);
      if (!relay?.usable) { relay?.retire(); relay = new Relay(url, this.kept.topic); this.open.set(url, relay); }
      return relay;
    }

    /** `null` : pas joint par ce relais, on peut essayer l'autre. */
    async attempt(url, cmd, args) {
      const k = this.kept;
      for (let round = 0; round < 2; round++) {
        const body = await seal(k.key, `bm1|req|${k.device}`, { ts: Date.now() + (k.offset ?? 0), cmd, args });
        const aad = `bm1|res|${k.device}|${hex(body.subarray(0, 12))}`;
        const { got, sent } = await this.relay(url).ask(body, ANSWER_TIMEOUT, (answer) => unseal(k.key, aad, answer));
        if (!got) return sent && cmd !== "state" ? failure("Réponse perdue : vérifie l'état avant de recommencer.") : null;
        if (!got.clock) return { url, ...got };
        k.offset = got.now - Date.now();
        await this.save();
      }
      return null;
    }

    async call(cmd, args) {
      const k = this.kept;
      // une liste vide ne doit pas couper le PC pour toujours : on n'a pas de Wi-Fi pour le retrouver
      const urls = [...(k.relays?.length ? k.relays : Object.keys(RELAYS))].sort((a, b) => (b === k.last) - (a === k.last));
      let got = null;
      if (cmd === "state") {
        // sans danger en double : si le premier relais tarde, on interroge aussi l'autre
        got = await Promise.any(urls.map(async (url, i) => {
          if (i) await new Promise((r) => setTimeout(r, i * SECOND_RELAY_AFTER));
          return (!got && await this.attempt(url, cmd, args)) || Promise.reject();
        }).map((one) => one.then((answer) => (got ??= answer)))).catch(() => null);
      } else for (const url of urls) if ((got = await this.attempt(url, cmd, args))) break;
      if (!got) return { ok: false, offline: true, error: "PC injoignable" };
      const { net, url, ...answer } = got;
      const changed = (net && this.remember(net)) || (url && k.last !== url);
      k.last = url ?? k.last;
      if (changed && pcs.get(k.id) === this) await this.save();
      return { ...answer, via: "internet", pc: k.name };
    }
  }

  /** Un nouvel appairage avec un PC déjà connu remplace l'ancien ; les autres PC ne bougent pas. */
  async function adopt(got, url) {
    const { net } = got;
    const old = [...pcs.values()].find(({ kept }) => (net.id && kept.pcId ? net.id === kept.pcId : net.pc && net.pc === kept.name));
    const raw = Uint8Array.from(atob(got.key), (c) => c.charCodeAt(0));
    const link = new Link({ id: old?.kept.id ?? `pc-${hex(crypto.getRandomValues(new Uint8Array(8)))}`, at: old?.kept.at ?? Date.now(), device: got.device, key: await aesKey(raw), topic: got.topic, last: url, offset: 0 });
    link.remember(net);
    await link.save();
    old?.close();
    pcs.set(link.kept.id, link);
    navigator.storage?.persist?.().catch(() => {});
    return link.kept.id;
  }

  const deviceName = () => (/iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "iPad" : /iPhone/.test(navigator.userAgent) ? "iPhone" : "Navigateur web");

  /** Le code donne le rendez-vous sur le relais et la clé ; il est échangé contre une clé durable. */
  async function pair(typed) {
    const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length === 8) return failure("Ce code court ne marche qu'avec Android. Sur le PC, choisis « Appairer à distance ou un iPhone » : le code fait 16 caractères.");
    if (code.length !== 16) return failure("Le code fait 16 caractères (affiché sur le PC).");
    const [raw, name] = await Promise.all([derive(code, "bm1|pair|far"), derive(code, "bm1|pair|rendezvous")]);
    const key = await aesKey(raw), body = await seal(key, "bm1|pair|req", { name: deviceName() });
    const aad = `bm1|pair|res|${hex(body.subarray(0, 12))}`;
    for (const url of Object.keys(RELAYS)) {
      const relay = new Relay(url, `bm-p-${hex(name.subarray(0, 16))}`);
      const { got } = await relay.ask(body, PAIR_TIMEOUT, (answer) => unseal(key, aad, answer));
      relay.close();
      if (got?.error) return failure(got.error);
      if (got) return { ok: true, pc: await adopt(got, url) };
    }
    return failure("Pas de réponse du PC. Vérifie qu'il affiche toujours ce code, avec « Accès extérieur : prêt », et qu'Internet marche sur l'iPhone.");
  }

  // L'iPhone coupe les liaisons d'une application en arrière-plan sans le dire : au retour, on en ouvre de neuves.
  document.addEventListener("visibilitychange", () => { if (document.hidden) for (const link of pcs.values()) link.retire(); });

  async function load() {
    const request = indexedDB.open("bots-manager", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("pcs", { keyPath: "id" });
    base = await done(request);
    for (const kept of (await done(store("readonly").getAll())).sort((a, b) => a.at - b.at)) pcs.set(kept.id, new Link(kept));
  }

  let orders = Promise.resolve();
  const reply = (id, work) => work.catch((e) => failure(String(e?.message ?? e))).then((result) => window.bmDone(id, result));

  window.bm = {
    ready: load(),
    version: document.querySelector('meta[name="version"]').content,
    /** Pas de Wi-Fi direct : app.js adapte ses explications. */
    farOnly: true,
    pcs: () => JSON.stringify([...pcs.values()].map(({ kept }) => ({ id: kept.id, name: kept.name ?? "" }))),
    call(id, pc, cmd, args) {
      const run = async () => pcs.get(pc)?.call(cmd, JSON.parse(args)) ?? failure("Ce PC a été oublié.");
      // les ordres partent dans l'ordre ; l'actualisation ne les fait pas attendre
      reply(id, cmd === "state" ? run() : (orders = orders.catch(() => {}).then(run)));
    },
    pair: (id, code) => void reply(id, pair(code)),
    forget(pc) {
      pcs.get(pc)?.close();
      pcs.delete(pc);
      done(store("readwrite").delete(pc)).catch(() => {});
    },
  };
})();
