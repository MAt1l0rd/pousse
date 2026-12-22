/* Tout le mouvement de l'app, et rien d'autre. Les écrans appellent ce module
 * et n'inventent jamais leurs valeurs : c'est ce qui donne une impression
 * d'unité.
 *
 * Trois règles, dans l'ordre : le visuel bouge avant le réseau ; tout repart de
 * la position affichée ; on n'anime que transform et opacity.
 */

// Rapport c / 2√k entre .75 et 1 : au-delà de 1 c'est mou, en deçà ça rebondit.
export const RESSORTS = {
  vif:   { raideur: 380, amorti: 30 },   // boutons, pilules
  doux:  { raideur: 170, amorti: 26 },   // entrées, listes, vol du portrait
  geste: { raideur: 260, amorti: 30 },   // fin d'un glisser, sans rebond visible
  feuille: { raideur: 320, amorti: 36 }, // aucun dépassement : 1 % de 700 px laisserait un vide en bas
};

const REDUIT = matchMedia('(prefers-reduced-motion: reduce)');
export const reduit = () => REDUIT.matches;
export const attendre = ms => new Promise(r => setTimeout(r, ms));

/* ---------- ressort JS : pour ce qu'un geste peut reprendre en plein vol ---------- */

export function ressort({ de = 0, vers = 1, vitesse = 0, raideur = 170, amorti = 26,
                          precision = 0.01, auPas, aLaFin }) {
  let x = de, v = vitesse, cible = vers, id = 0, avant = 0, fini = false;
  const finir = () => { x = cible; v = 0; fini = true; id = 0; auPas?.(x, 0); aLaFin?.(); };
  const image = t => {
    // Plafond de 64 ms : pas d'explosion au retour d'un onglet en veille.
    let dt = avant ? Math.min(0.064, (t - avant) / 1000) : 1 / 60;
    avant = t;
    while (dt > 0) {                     // sous-pas de 4 ms : même ressenti à 60 et 120 Hz
      const h = Math.min(0.004, dt);
      v += (-raideur * (x - cible) - amorti * v) * h;
      x += v * h;
      dt -= h;
    }
    if (Math.abs(cible - x) < precision && Math.abs(v) < precision * 10) return finir();
    auPas?.(x, v);
    id = requestAnimationFrame(image);
  };
  if (reduit()) queueMicrotask(finir);
  else id = requestAnimationFrame(image);
  return {
    get valeur() { return x; },
    get vitesse() { return v; },
    arreter() { cancelAnimationFrame(id); id = 0; fini = true; },
    get fini() { return fini; },
  };
}

/* ---------- le même ressort, confié au navigateur ---------- */

function echantillonner({ raideur, amorti }) {
  const pts = []; let x = 0, v = 0, t = 0; const h = 0.004;
  while (t < 2) {
    v += (-raideur * (x - 1) - amorti * v) * h; x += v * h; t += h; pts.push(x);
    if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break;
  }
  const n = 40, ech = [0];
  for (let i = 1; i < n; i++) ech.push(pts[Math.round(i / n * (pts.length - 1))]);
  ech.push(1);
  return { easing: `linear(${ech.map(e => +e.toFixed(4)).join(', ')})`, duree: Math.round(t * 1000) };
}

const AVEC_LINEAR = CSS.supports('transition-timing-function', 'linear(0, 1)');
const REPLIS = { vif: 'cubic-bezier(.3, 1.3, .5, 1)', doux: 'cubic-bezier(.2, .8, .2, 1)',
                 geste: 'cubic-bezier(.2, .8, .2, 1)', feuille: 'cubic-bezier(.2, .8, .2, 1)' };
const COURBES = {};
for (const [nom, r] of Object.entries(RESSORTS)) {
  const { easing, duree } = echantillonner(r);
  COURBES[nom] = { easing: AVEC_LINEAR ? easing : REPLIS[nom], duree };
  document.documentElement.style.setProperty(`--ressort-${nom}`, COURBES[nom].easing);
  document.documentElement.style.setProperty(`--duree-${nom}`, `${duree}ms`);
}

// `n.animate`, sauf sous « réduire le mouvement » : même promesse, aucun mouvement.
export function animer(n, images, { ressort: nom, ...options } = {}) {
  if (reduit() || !n?.animate) return { finished: Promise.resolve(), cancel() {} };
  const opt = nom ? { easing: COURBES[nom].easing, duration: COURBES[nom].duree, ...options } : options;
  return n.animate(images, opt);
}

// Sorties : plus courtes que les entrées, l'utilisateur a déjà décidé de partir.
export const SORTIE = { duration: 110, easing: 'ease-in', fill: 'forwards' };

export async function fondreEtRetirer(n) {
  try { await animer(n, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' }).finished; }
  catch { /* annulée */ }
  n.remove();
}

/* ---------- entrées ---------- */

// Plafonnée à 12 : au-delà, le dernier arrive trop tard pour qu'on le relie au geste.
export function cascade(blocs, { pas = 40, dy = 10, max = 12 } = {}) {
  [...blocs].slice(0, max).forEach((n, i) => animer(n, [
    { opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' },
  ], { ressort: 'doux', delay: i * pas, fill: 'backwards' }));
}

// Une image pas encore décodée apparaît en fondu plutôt que d'un coup.
export function fondreImages(racine) {
  racine.querySelectorAll('img').forEach(img => {
    if (img.complete) return;
    img.addEventListener('load', () =>
      animer(img, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' }), { once: true });
  });
}

// La courbe se trace une fois, à l'arrivée sur la fiche : jamais au redessin.
export function tracer(racine) {
  racine.querySelectorAll('svg.courbe path[fill="none"]').forEach(trait => {
    const l = trait.getTotalLength();
    trait.style.strokeDasharray = l;
    animer(trait, [{ strokeDashoffset: l }, { strokeDashoffset: 0 }],
      { duration: 900, easing: 'cubic-bezier(.4, 0, .2, 1)', delay: 150, fill: 'backwards' })
      .finished?.then(() => { trait.style.strokeDasharray = ''; }).catch(() => {});
  });
}

/* ---------- FLIP : redessiner sans que rien ne saute ----------
   `rendu` peut tout refaire en innerHTML : la clé `data-cle` relie l'ancien nœud
   au nouveau. Ce qui a bougé glisse, ce qui est neuf paraît, ce qui part s'efface. */

const visible = r => r.bottom > 0 && r.top < innerHeight && r.width > 0;

export function transposer(racine, rendu) {
  const avant = new Map();
  const images = new Map();
  racine.querySelectorAll('[data-cle]').forEach(n => avant.set(n.dataset.cle, {
    n, r: n.getBoundingClientRect(), texte: n.hasAttribute('data-fondu') ? n.textContent : null,
  }));
  racine.querySelectorAll('img').forEach(i => images.set(i.getAttribute('src'), i));
  const deja = avant.size > 0;

  rendu();

  // Les <img> déjà décodées sont reprises telles quelles : sans ça, chaque
  // redessin refait clignoter toute la grille le temps de les redécoder.
  racine.querySelectorAll('img').forEach(i => {
    const ancienne = images.get(i.getAttribute('src'));
    if (ancienne && ancienne !== i) { images.delete(i.getAttribute('src')); i.replaceWith(ancienne); }
  });
  fondreImages(racine);
  if (!deja || reduit()) return;

  // Mesurer d'abord, écrire ensuite : alterner forcerait un recalcul par nœud.
  const presents = [...racine.querySelectorAll('[data-cle]')]
    .map(n => ({ n, r: n.getBoundingClientRect(), a: avant.get(n.dataset.cle) }));
  const cles = new Set(presents.map(p => p.n.dataset.cle));
  const decalages = new Map();
  let neufs = 0;
  for (const { n, r, a } of presents) {
    if (!a) {
      // Un enfant d'un parent tout neuf n'a pas d'animation propre.
      if (n.parentElement.closest('[data-cle]') && !avant.has(n.parentElement.closest('[data-cle]').dataset.cle)) continue;
      if (visible(r)) animer(n, [
        { opacity: 0, transform: 'translateY(8px) scale(.985)' }, { opacity: 1, transform: 'none' },
      ], { ressort: 'doux', delay: Math.min(neufs++, 14) * 22, fill: 'backwards' });
      continue;
    }
    const parent = n.parentElement.closest('[data-cle]');
    const dp = parent && decalages.get(parent) || { x: 0, y: 0 };
    const x = a.r.left - r.left, y = a.r.top - r.top;
    decalages.set(n, { x, y });
    const dx = x - dp.x, dy = y - dp.y;
    if ((Math.abs(dx) >= 1 || Math.abs(dy) >= 1) && (visible(r) || visible(a.r))) {
      animer(n, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { ressort: 'doux' });
    }
    if (a.texte != null && a.texte !== n.textContent) {
      animer(n, [{ opacity: .25 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }
  }
  // Ce qui part reste le temps de s'effacer, à sa dernière place.
  for (const [cle, { n, r }] of avant) {
    const parentParti = n.parentElement?.closest?.('[data-cle]');
    if (cles.has(cle) || !visible(r) || (parentParti && !cles.has(parentParti.dataset.cle))) continue;
    Object.assign(n.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`,
      width: `${r.width}px`, height: `${r.height}px`, margin: 0, pointerEvents: 'none', zIndex: 5 });
    document.body.append(n);
    fondreEtRetirer(n);
  }
}

/* ---------- panneaux dépliés : <details> partout ----------
   Le contenu se révèle en clip-path, ce qui est dessous glisse en FLIP : la
   hauteur saute d'un coup pour le navigateur, jamais pour l'œil. */

function dessous(n) {
  const borne = n.closest('.feuille') || document.body;
  const out = [];
  for (let c = n; c && c !== borne; c = c.parentElement) {
    for (let s = c.nextElementSibling; s; s = s.nextElementSibling) {
      if (!s.matches('.fond, .voile, [hidden]')) out.push(s);
    }
  }
  return out;
}

function deplacerDessous(details, changer) {
  const ns = dessous(details);
  const avant = ns.map(n => n.getBoundingClientRect().top);
  changer();
  ns.forEach((n, i) => {
    const dy = avant[i] - n.getBoundingClientRect().top;
    n.getAnimations().forEach(a => a.cancel());
    if (Math.abs(dy) >= 1) animer(n, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { ressort: 'doux' });
  });
}

const contenu = d => [...d.children].filter(n => n.tagName !== 'SUMMARY');

async function basculer(d) {
  contenu(d).forEach(n => n.getAnimations().forEach(a => a.cancel()));
  if (!d.open || d.dataset.ferme) {
    delete d.dataset.ferme;
    deplacerDessous(d, () => { d.open = true; });
    contenu(d).forEach(n => animer(n, [
      { clipPath: 'inset(0 0 100% 0)', opacity: 0 }, { clipPath: 'inset(-40px -40px -40px -40px)', opacity: 1 },
    ], { ressort: 'doux' }));
    return;
  }
  d.dataset.ferme = '1';
  const sorties = contenu(d).map(n => animer(n, [
    { clipPath: 'inset(-40px -40px -40px -40px)', opacity: 1 }, { clipPath: 'inset(0 0 100% 0)', opacity: 0 },
  ], { duration: 130, easing: 'ease-in', fill: 'forwards' }).finished);
  try { await Promise.all(sorties); } catch { return; }   // rouvert en plein vol
  delete d.dataset.ferme;
  deplacerDessous(d, () => { d.open = false; });
  contenu(d).forEach(n => n.getAnimations().forEach(a => a.cancel()));
}

/* ---------- pilule partagée : le choix glisse d'une option à l'autre ---------- */

export function pilules(racine) {
  racine.querySelectorAll('.chips').forEach(groupe => {
    if (!groupe.querySelector('input[type=radio]')) return;
    groupe.classList.add('chips--pilule');
    const p = document.createElement('span');
    p.className = 'pilule';
    groupe.prepend(p);
    const placer = doux => {
      const c = groupe.querySelector('input:checked')?.closest('.chip');
      p.hidden = !c;
      if (!c) return;
      p.style.transition = doux ? '' : 'none';
      p.style.transform = `translate(${c.offsetLeft}px, ${c.offsetTop}px)`;
      p.style.width = `${c.offsetWidth}px`;
      p.style.height = `${c.offsetHeight}px`;
    };
    groupe.addEventListener('change', () => placer(true));
    placer(false);
    new ResizeObserver(() => placer(false)).observe(groupe);
  });
}

/* ---------- gestes ---------- */

const elastique = (x, d, c = 0.55) => (x * d * c) / (d + c * x);
// Au-delà des bornes, ça résiste sans jamais couper le geste.
export function borner(x, min, max, d = 120) {
  if (x < min) return min - elastique(min - x, d);
  if (x > max) return max + elastique(x - max, d);
  return x;
}

// Là où le geste emmène, pas là où on l'a lâché. .99 : environ 0,1 s de vitesse.
export const projeter = (vitesse, taux = 0.99) => (vitesse / 1000) * taux / (1 - taux);

// Le doigt commande 1:1. La vitesse ne se lit que sur les 80 dernières ms :
// une moyenne sur tout le geste ignorerait le lancer final.
export function geste(zone, { axe = 'x', seuil = 6, garde, surDebut, surPas, surFin, signal }) {
  const courant = { id: null, x0: 0, y0: 0, actif: false, points: [] };
  const lire = ev => axe === 'x' ? ev.clientX - courant.x0 : ev.clientY - courant.y0;
  const finir = (ev, annule) => {
    if (ev.pointerId !== courant.id) return;
    courant.id = null;
    if (!courant.actif) return;
    const fin = courant.points.at(-1);
    const debut = courant.points.find(p => fin.t - p.t <= 80) || fin;
    const dt = Math.max(1, fin.t - debut.t);
    surFin?.(lire(ev), annule ? 0 : (fin.d - debut.d) / dt * 1000, annule);
    // Le relâcher d'un glisser n'est pas un clic sur ce qui se trouve dessous.
    const bloquer = e => { e.stopPropagation(); e.preventDefault(); };
    addEventListener('click', bloquer, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', bloquer, { capture: true }), 60);
  };
  zone.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || courant.id != null || garde?.(ev)) return;
    Object.assign(courant, { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, actif: false, points: [] });
  }, { signal });
  zone.addEventListener('pointermove', ev => {
    if (ev.pointerId !== courant.id) return;
    const dx = ev.clientX - courant.x0, dy = ev.clientY - courant.y0;
    if (!courant.actif) {
      if (Math.abs(dx) < seuil && Math.abs(dy) < seuil) return;
      const lui = axe === 'x' ? dx : dy, autre = axe === 'x' ? dy : dx;
      if (Math.abs(lui) < Math.abs(autre) * 1.2) { courant.id = null; return; }
      courant.actif = true;
      zone.setPointerCapture(ev.pointerId);
      surDebut?.();
    }
    const d = lire(ev);
    courant.points.push({ t: ev.timeStamp, d });
    if (courant.points.length > 6) courant.points.shift();
    surPas?.(d);
  }, { signal });
  zone.addEventListener('pointerup', ev => finir(ev, false), { signal });
  zone.addEventListener('pointercancel', ev => finir(ev, true), { signal });
}

/* ---------- feuilles ----------
   Position unique `y`, écrite par le ressort comme par le doigt : on peut
   rattraper une feuille en plein vol, et la jeter d'un coup vers le bas. */

export function montrerFeuille(hote, html) {
  hote.insertAdjacentHTML('beforeend', html);
  const voile = hote.lastElementChild;
  const form = voile.querySelector('[data-formulaire]');
  let y = 0, h = 0, anim = null, partie = false, base = 0;
  const placer = v => {
    y = v;
    form.style.transform = `translate3d(0, ${v}px, 0)`;
    voile.style.backgroundColor = `rgba(7, 20, 13, ${0.6 * Math.max(0, 1 - v / (h || 1))})`;
  };
  const lancer = (vers, vitesse, aLaFin) => {
    anim?.arreter();
    anim = ressort({ de: y, vers, vitesse, ...RESSORTS.feuille, precision: 0.5, auPas: placer, aLaFin });
  };
  h = form.getBoundingClientRect().height + 20;
  placer(h);
  lancer(0, 0);

  const fermer = (vitesse = 0) => new Promise(resolve => {
    if (partie) return resolve();
    partie = true;
    voile.style.pointerEvents = 'none';
    // Pas de rebond au retour, et plus vite qu'à l'aller.
    anim?.arreter();
    anim = ressort({ de: y, vers: h, vitesse, raideur: 520, amorti: 46, precision: 1, auPas: placer,
                     aLaFin: () => { voile.remove(); resolve(); } });
  });

  voile.addEventListener('click', ev => { if (ev.target === voile) fermer(); });
  voile.querySelector('[data-fermer]')?.addEventListener('click', () => fermer());
  geste(voile.querySelector('.feuille__tete'), {
    axe: 'y',
    garde: ev => ev.target.closest('button'),
    surDebut: () => { anim?.arreter(); base = y; },
    surPas: d => placer(borner(base + d, 0, h)),
    surFin: (d, v, annule) => {
      if (partie) return;
      if (!annule && y + projeter(v) > h * 0.45) fermer(v);
      else lancer(0, Math.max(-2400, Math.min(2400, v)));
    },
  });
  pilules(form);
  return { voile, form, fermer };
}

/* ---------- vol partagé ----------
   Le portrait quitte sa carte et va se poser en haut de la fiche : c'est ce qui
   dit « tu es entré DANS cette plante », et le chemin inverse dit où elle était. */

let volEnCours = null;
export function arreterVol() { volEnCours?.(); volEnCours = null; }

// La boîte de l'image dessinée dans la boîte de l'élément (object-fit: contain, en bas).
function boiteDessinee(n) {
  const r = n.getBoundingClientRect();
  if (n.tagName !== 'IMG' || !n.naturalWidth) return r;
  const k = Math.min(r.width / n.naturalWidth, r.height / n.naturalHeight);
  const w = n.naturalWidth * k, hh = n.naturalHeight * k;
  return { left: r.left + (r.width - w) / 2, top: r.bottom - hh, width: w, height: hh };
}

export const estVisible = n => { const r = n?.getBoundingClientRect(); return !!r && visible(r); };

export function vol(de, vers, { fondreAvant = 0 } = {}) {
  arreterVol();
  if (reduit() || !de || !vers) return Promise.resolve();
  const a = boiteDessinee(de), b = boiteDessinee(vers);
  if (!a.width || !b.width) return Promise.resolve();
  const clone = de.cloneNode(true);
  // À l'aller, la grande image tout de suite si elle est là : la vignette, agrandie, serait floue.
  if (fondreAvant && vers.tagName === 'IMG' && vers.complete && clone.tagName === 'IMG') clone.src = vers.src;
  clone.classList.add('vol');
  Object.assign(clone.style, { left: `${b.left}px`, top: `${b.top}px`,
    width: `${b.width}px`, height: `${b.height}px` });
  document.body.append(clone);
  const montres = [de, vers];
  montres.forEach(n => { n.style.visibility = 'hidden'; });
  const s = a.width / b.width;
  const trajet = clone.animate([
    { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${s})` },
    { transform: 'none' },
  ], { easing: COURBES.doux.easing, duration: COURBES.doux.duree });
  // Le vol ne prend pas `de` en otage : dès la fin, tout revient à sa place.
  const fini = () => { clone.remove(); montres.forEach(n => { n.style.visibility = ''; }); };
  volEnCours = () => { trajet.cancel(); fini(); };
  if (fondreAvant) {
    // Le portrait de la fiche est sous un voile : il prend le relais en fondu
    // avant la fin, sinon l'arrivée se verrait comme un assombrissement soudain.
    vers.style.visibility = '';
    animer(clone, [{ opacity: 1 }, { opacity: 0 }], { duration: 170, delay: fondreAvant, easing: 'ease-out', fill: 'forwards' });
  }
  return trajet.finished.then(() => { fini(); volEnCours = null; }).catch(() => {});
}

/* ---------- branchement global ---------- */

// Sur iOS, `:active` ne s'allume que si la page écoute le toucher.
addEventListener('touchstart', () => {}, { passive: true });

addEventListener('click', ev => {
  const s = ev.target.closest?.('summary');
  if (!s || ev.defaultPrevented || reduit()) return;
  ev.preventDefault();
  basculer(s.parentElement);
});
