// L'équivalent du launcher Windows : garde la version installée (elle s'ouvre même sans Internet) et
// installe la suivante. Ce fichier contient l'empreinte de tous les autres : dès que l'un change,
// Safari voit une nouvelle version. Rempli par build.mjs.
"use strict";

const FILES = {
  "app.js": "43ffa3cf59af397ca1956d354f3511feb1b016ef2d450ef401fc4f0caa356a95",
  "app.css": "7f8d7a61cfd39d729cb3f9771b720930c02c3268a9eaa07747c76cf4bf7a810e",
  "fonts.css": "44510a57e88fc867ed5cacf671efa484bcc10f8617f6586d98a6a7416ddebb09",
  "bridge.js": "7c3e60187db67985ef3f1439849bac7e209f1e059ef393a651e941667b1c0dbd",
  "icon-180.png": "eb9eab96fa16d9e43c55e6f07767134132f1b55af9c3cf72404f57d959724f4f",
  "icon-512.png": "77a75919f0cab6192e47d49680cba1bcd146986b95af8116210fb0c0c386c3f5",
  "index.html": "4686bbbe6e8bb4180ae6694e9da6893c5c0fbdb352ef30768ee58aba02919118",
  "ios.css": "a2a759bf89936d53419c150d5ae7d471296dcdcf4a18a24c87c5d8220234b2b5",
  "launcher.js": "b4cf3e97cf9e1349f9c45f615646557c8f21e2c2df73fc15239917a9fd1c1e39",
  "manifest.webmanifest": "9c956a7d2d7ba60597e82ed7342f8eecfa132e5a11bda39f4d26aa40e34098ab"
}; // { nom: sha256 }
const CACHE = "bots-manager-af048ea7820bb042";

async function take(cache, [name, sha256]) {
  // l'empreinte dans l'adresse évite de recevoir l'ancien fichier, resté dans un cache intermédiaire
  const answer = await fetch(`${name}?${sha256.slice(0, 12)}`, { cache: "no-store" });
  if (!answer.ok) throw new Error(`${name} : ${answer.status}`);
  const body = await answer.arrayBuffer();
  const got = [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (got !== sha256) throw new Error(`${name} : fichier abîmé`);
  await cache.put(name, new Response(body, { headers: { "content-type": answer.headers.get("content-type") ?? "application/octet-stream" } }));
}

// Un seul fichier manquant ou abîmé, et la version précédente reste en place.
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((cache) => Promise.all(Object.entries(FILES).map((f) => take(cache, f))))));

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("bots-manager-") && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("message", (e) => { if (e.data === "apply") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  const name = request.mode === "navigate" ? "index.html" : url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (!Object.hasOwn(FILES, name)) return;
  e.respondWith(caches.open(CACHE).then((cache) => cache.match(name)).then((kept) => kept ?? fetch(request)));
});
