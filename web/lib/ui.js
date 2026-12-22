/* Petits outils partagés par les écrans : DOM, dates, icônes, courbe. */

import { illustration } from './illus.js';
import { animer, fondreEtRetirer } from './mouvement.js';

export const $ = (sel, racine = document) => racine.querySelector(sel);

export function el(tag, classe, texte) {
  const n = document.createElement(tag);
  if (classe) n.className = classe;
  if (texte != null) n.textContent = texte;
  return n;
}

export function vider(n) { while (n.firstChild) n.removeChild(n.firstChild); }

// Tout texte venant des données passe par ici avant d'entrer dans du HTML.
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- dates ---------- */

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
              'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function jourCourant() {
  const p = new URLSearchParams(location.search).get('jour');
  if (p) return p;
  // ⚠️ PAS `toISOString()` : il rend la date UTC. À Montréal (UTC−4), tout
  // ce qui se passe après 20 h locales tombait déjà au lendemain — le
  // formulaire proposait demain par défaut, et le serveur refusait à juste
  // titre une date future. Un bug qui ne se manifeste que le soir.
  const d = new Date();
  const deuxChiffres = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
}

export function dateFR(iso, { annee = false } = {}) {
  const [a, m, j] = iso.split('-').map(Number);
  return `${j} ${MOIS[m - 1]}${annee ? ' ' + a : ''}`;
}

// Intl est dans le navigateur : aucune table de jours à maintenir, et
// midi plutôt que minuit pour qu'un fuseau ne décale pas la date d'un jour.
export function dateLongueFR(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR',
    { weekday: 'long', day: 'numeric', month: 'long' });
}

export function ecartJours(isoA, isoB) {
  return Math.round((Date.parse(isoB + 'T00:00:00') - Date.parse(isoA + 'T00:00:00')) / 864e5);
}

// « aujourd'hui », « hier », « il y a 3 j », « il y a 4 mois ».
export function depuis(iso, jour = jourCourant()) {
  const n = ecartJours(iso, jour);
  if (n <= 0) return "aujourd'hui";
  if (n === 1) return 'hier';
  if (n < 31) return `il y a ${n} j`;
  const mois = Math.round(n / 30.44);
  if (mois < 12) return `il y a ${mois} mois`;
  const ans = Math.floor(mois / 12);
  return `il y a ${ans} an${ans > 1 ? 's' : ''}`;
}

// L'échéance telle qu'on veut la lire : le retard d'abord, il commande l'action.
export function echeanceTexte(soin) {
  // Tourner ou nettoyer ne tue personne : ces soins n'ont pas de « retard ».
  if (soin.du && soin.type && soin.type !== 'arrosage') return 'quand tu veux';
  if (soin.retard_jours > 0) return `${soin.retard_jours} j de retard`;
  if (soin.du) return "aujourd'hui";
  if (soin.dans_jours === 1) return 'demain';
  // Au-dela d'un trimestre, « dans 430 j » ne se represente plus.
  if (soin.dans_jours > 75) return `dans ${Math.round(soin.dans_jours / 30.44)} mois`;
  return `dans ${soin.dans_jours} j`;
}

/* ---------- icônes ---------- */

const TRAITS = 'fill="none" stroke="currentColor" stroke-width="1.7" '
             + 'stroke-linecap="round" stroke-linejoin="round"';

const CHEMINS = {
  arrosage: `<path d="M12 3.5c3.6 4 5.5 6.6 5.5 9.1a5.5 5.5 0 0 1-11 0c0-2.5 1.9-5.1 5.5-9.1z" ${TRAITS}/>`,
  fertilisation: `<path d="M12 20c0-5 3-9 8-10-1 6-4 9-8 10z" ${TRAITS}/><path d="M12 20c0-4-2.5-7-6.5-8 .8 5 3.3 7.4 6.5 8z" ${TRAITS}/><path d="M12 20v-3" ${TRAITS}/>`,
  rotation: `<path d="M20 12a8 8 0 1 1-2.6-5.9" ${TRAITS}/><path d="M20 3.5V8h-4.5" ${TRAITS}/>`,
  nettoyage: `<path d="M6 20c4-1 7-4 8-8" ${TRAITS}/><path d="M14 12c2.6-.6 4.4-2.4 5-5-2.6.6-4.4 2.4-5 5z" ${TRAITS}/><path d="M4 6l1.2 2.4L7.6 9.6 5.2 10.8 4 13.2 2.8 10.8.4 9.6l2.4-1.2z" ${TRAITS}/>`,
  rempotage: `<path d="M5 9h14l-1.4 10.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8z" ${TRAITS}/><path d="M4 6h16v3H4z" ${TRAITS}/><path d="M12 9V3" ${TRAITS}/>`,
  observation: `<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" ${TRAITS}/><circle cx="12" cy="12" r="2.6" ${TRAITS}/>`,
  retour: `<path d="M15 19l-7-7 7-7" ${TRAITS}/>`,
  suivant: `<path d="M9 5l7 7-7 7" ${TRAITS}/>`,
  coche: `<path d="M20 6L9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  plus: `<path d="M12 5v14M5 12h14" ${TRAITS}/>`,
  fermer: `<path d="M6 6l12 12M18 6L6 18" ${TRAITS}/>`,
  lieu: `<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" ${TRAITS}/><circle cx="12" cy="10" r="2.4" ${TRAITS}/>`,
  crayon: `<path d="M4 20h4L20 8l-4-4L4 16z" ${TRAITS}/>`,
  corbeille: `<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" ${TRAITS}/>`,
};

export function icone(nom, taille = 20) {
  return `<svg class="ic" width="${taille}" height="${taille}" viewBox="0 0 24 24"
    aria-hidden="true" focusable="false">${CHEMINS[nom] || CHEMINS.observation}</svg>`;
}

/* ---------- courbe de croissance ---------- */

// Sparkline : la série est courte par nature (quelques mesures), donc pas de
// bibliothèque — un polyline et deux repères suffisent.
export function courbe(points, { largeur = 300, hauteur = 72, couleur = 'var(--sauge)' } = {}) {
  if (points.length < 2) return '';
  const xs = points.map(p => Date.parse(p.date));
  const ys = points.map(p => p.valeur);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const px = 10, py = 12;
  const X = v => px + (x1 === x0 ? 0.5 : (v - x0) / (x1 - x0)) * (largeur - px * 2);
  const Y = v => hauteur - py - (y1 === y0 ? 0.5 : (v - y0) / (y1 - y0)) * (hauteur - py * 2);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)} ${Y(p.valeur).toFixed(1)}`).join(' ');
  const aire = `${d} L${X(x1).toFixed(1)} ${hauteur} L${X(x0).toFixed(1)} ${hauteur} Z`;
  return `<svg class="courbe" viewBox="0 0 ${largeur} ${hauteur}" preserveAspectRatio="none"
      role="img" aria-label="Évolution de ${esc(points[0].libelle || 'la mesure')}">
    <path d="${aire}" fill="${couleur}" opacity=".12"/>
    <path d="${d}" fill="none" stroke="${couleur}" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${points.map((p, i) => `<circle cx="${X(xs[i]).toFixed(1)}" cy="${Y(p.valeur).toFixed(1)}"
      r="${i === points.length - 1 ? 3.6 : 2.4}" fill="${couleur}"/>`).join('')}
  </svg>`;
}

/* ---------- états ---------- */

// La forme du squelette suit l'écran qui arrive, pour que la page ne saute pas
// quand le contenu remplace l'attente.
export function chargement(hote, forme = 'liste') {
  const blocs = {
    liste: '<div></div><div></div><div></div><div></div>',
    grille: '<div class="skel__bandeau"></div><div></div><div></div><div></div><div></div>',
    fiche: '<div class="skel__portrait"></div><div class="skel__titre"></div><div></div><div></div><div></div>',
  };
  hote.innerHTML = `<div class="skel skel--${forme in blocs ? forme : 'liste'}">${blocs[forme] || blocs.liste}</div>`;
}

export function erreur(hote, message, reessayer) {
  vider(hote);
  const bloc = el('div', 'vide');
  bloc.setAttribute('role', 'alert');
  bloc.append(el('p', 'vide__titre', 'Rien ne répond'),
              el('p', 'vide__texte', message));
  if (reessayer) {
    const b = el('button', 'bouton', 'Réessayer');
    b.addEventListener('click', reessayer);
    bloc.append(b);
  }
  hote.append(bloc);
}

/* L'app marche sans IA : ce n'est pas une panne, donc ni alerte ni « Réessayer ». */
export function sansIA(hote, quoi, retour) {
  vider(hote);
  const bloc = el('div', 'vide');
  const b = el('button', 'bouton', 'Retour');
  b.addEventListener('click', () => { location.hash = retour; });
  bloc.append(el('p', 'vide__titre', 'Il manque une clé d’IA'),
              el('p', 'vide__texte', `${quoi} a besoin d’un service d’IA. `
                + 'Le README explique comment brancher ta clé. Tout le reste fonctionne sans.'), b);
  hote.append(bloc);
}

/* ---------- attente bloquante ----------

   Un appel au modèle dure trente à quarante secondes. Pendant ce temps, la
   requête est EN VOL : si on quitte l'écran, elle revient quand même, et
   écrivait alors son résultat dans un écran qui n'existait plus — on se
   retrouvait projeté dans l'ajout d'une plante depuis l'accueil, ou avec un
   « l'examen a échoué » posé par-dessus une autre page.

   Découvert par quelqu'un d'autre que moi, qui a simplement fait retour
   pendant l'analyse. C'est le scénario normal, pas le cas limite.

   Deux protections, parce qu'une seule ne suffit pas :
   le voile couvre tout, donc plus rien n'est cliquable dessous ;
   et si le hash change malgré tout (geste de retour du système, que rien
   n'intercepte de façon fiable), on revient sur l'écran de départ. Le bouton
   « Annuler » reste la seule sortie, et il MARQUE l'abandon : la réponse qui
   arrivera ensuite n'écrira nulle part. */

export class Abandon extends Error {}

export async function pendant(titre, sous, faire) {
  const depart = location.hash || '#/';
  let abandonne = false;

  const voile = el('div', 'voile');
  voile.innerHTML = `<div class="attente">
    <div class="attente__pulse">${icone('observation', 30)}</div>
    <p class="attente__titre">${esc(titre)}</p>
    <p class="attente__sous">${esc(sous)}</p>
    <p class="voile__garde">Reste sur cet écran — quitter maintenant perdrait
      l'analyse en cours.</p>
    <button class="bouton" type="button" data-annuler>Annuler</button>
  </div>`;
  // Annuler doit rendre la main TOUT DE SUITE : la requête, elle, continue
  // jusqu'au bout côté serveur, on ne peut que décider d'ignorer sa réponse.
  // Faire attendre l'utilisateur après un clic sur « Annuler » serait le
  // laisser croire que le bouton ne marche pas.
  voile.querySelector('[data-annuler]').addEventListener('click', () => {
    abandonne = true;
    fondreEtRetirer(voile);
  });

  // Le geste de retour du système ne se bloque pas proprement sur iOS : on le
  // rattrape après coup plutôt que de prétendre l'empêcher.
  const retenir = () => {
    if (!abandonne && (location.hash || '#/') !== depart) location.hash = depart;
  };
  addEventListener('hashchange', retenir);
  document.body.append(voile);

  try {
    const valeur = await faire();
    if (abandonne) throw new Abandon();
    return valeur;
  } finally {
    removeEventListener('hashchange', retenir);
    if (voile.isConnected) fondreEtRetirer(voile);
  }
}

/* ---------- jauge de lumière ----------
   Trois soleils sur une piste de trois, remplis jusqu'au besoin de l'espèce.
   Remplace les émoji : un glyphe dessiné suit la couleur et la graisse du
   reste de la page, un émoji impose la police système d'Apple. */

function glypheSoleil(actif) {
  return `<svg class="jl__s${actif ? ' est-on' : ''}" viewBox="0 0 16 16"
    width="12" height="12" aria-hidden="true">
    <circle cx="8" cy="8" r="3.1"/>
    <g class="jl__rayons"><path d="M8 .9v2M8 13.1v2M.9 8h2M13.1 8h2
      M2.98 2.98l1.4 1.4M11.62 11.62l1.4 1.4M13.02 2.98l-1.4 1.4M4.38 11.62l-1.4 1.4"/></g>
  </svg>`;
}

const GLYPHE_LUNE = `<svg class="jl__lune" viewBox="0 0 16 16" width="12" height="12"
  aria-hidden="true"><path d="M13.4 9.9A5.6 5.6 0 0 1 6.1 2.6a5.7 5.7 0 1 0 7.3 7.3z"/></svg>`;

const GLYPHE_INTERDIT = `<svg class="jl__non" viewBox="0 0 16 16" width="12" height="12"
  aria-hidden="true"><circle cx="8" cy="8" r="3.1"/><path d="M2.6 13.4 13.4 2.6"/></svg>`;

export function jaugeLumiere(besoin, { texte = true } = {}) {
  if (!besoin || besoin.niveau == null) return '';
  const soleils = [1, 2, 3].map(i => glypheSoleil(i <= besoin.niveau)).join('');
  const lune = besoin.ombre_ok || besoin.niveau === 0 ? GLYPHE_LUNE : '';
  // Un symbole barré seul laisse deviner ; on écrit ce qui est interdit.
  const interdit = besoin.restriction
    ? `<span class="jl__interdit">${GLYPHE_INTERDIT}${
         texte ? `<span>jamais de ${esc(besoin.restriction)}</span>` : ''}</span>`
    : '';
  const titre = [besoin.label, besoin.restriction ? `jamais de ${besoin.restriction}` : '']
    .filter(Boolean).join(' · ');
  return `<span class="jauge-lum" title="${esc(titre)}">
    <span class="jl__piste">${soleils}${lune}</span>
    ${texte && besoin.label ? `<span class="jl__txt">${esc(besoin.label)}</span>` : ''}
    ${interdit}
  </span>`;
}

/* ---------- rappels d'arrosage ---------- */

// Le ton suit ce que l'app sait vraiment : une plante arrosée il y a 9 jours
// n'est pas forcément assoiffée, elle est peut-être juste lente à sécher. Seul
// `oublie` (très au-delà du rythme) a droit à l'ambre ; `a_verifier` reste doux.
// Renvoie null quand l'API ne fournit pas `etat` (mock, autre type de soin) :
// l'appelant retombe alors sur l'échéance classique.
export function rappelArrosage(s) {
  if (!s || s.type !== 'arrosage' || !s.etat) return null;
  if (s.jours_depuis == null) return { texte: 'Jamais arrosée dans l’app', classe: 'est-doux', etat: s.etat };
  if (s.etat === 'oublie') return { texte: `Ça fait ${s.jours_depuis} j`, classe: 'est-du', etat: s.etat };
  if (s.etat === 'a_verifier') {
    return { texte: `À vérifier · arrosée il y a ${s.jours_depuis} j`, classe: 'est-doux', etat: s.etat };
  }
  return { texte: echeanceTexte(s), classe: '', etat: s.etat };
}

// Portrait détouré (PNG transparent, ombre comprise) si la plante en a un,
// sinon le dessin. L'image n'a ni fond ni bord : le CSS ne fait que l'ancrer.
// `carte` : la vignette de la grille, décodée à part pour ne pas bloquer le
// défilement. Sinon la grande image, décodée avant d'être peinte : le portrait
// de la fiche ne doit jamais apparaître vide, même une image.
export function visuelPlante(p, { carte = false } = {}) {
  if (!p.portrait) return illustration(p.cle, p.dessin, p.dessin_parametres);
  return carte
    ? `<img class="portrait" src="${esc(p.portrait_carte || p.portrait)}" alt="" width="480" height="480" decoding="async">`
    : `<img class="portrait" src="${esc(p.portrait)}" alt="" decoding="sync">`;
}

/* ---------- réponses aux gestes ---------- */

// Un mot qui paraît puis s'efface, pour ce qui n'a pas abouti : un bouton qui
// revient à son état initial sans explication ressemblerait à une panne.
export function signaler(texte) {
  document.querySelector('.signal')?.remove();
  const n = el('p', 'signal', texte);
  n.setAttribute('role', 'status');
  n.setAttribute('aria-live', 'polite');
  document.body.append(n);
  animer(n, [{ opacity: 0, transform: 'translate(-50%, 12px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }],
    { ressort: 'vif' });
  setTimeout(() => fondreEtRetirer(n), 2800);
}

// Le bouton répond tout de suite, le réseau suit. En cas d'échec il redevient
// ce qu'il était et on dit pourquoi, au lieu de laisser croire que c'est fait.
export async function agir(bouton, faire, { attente = 'Noté' } = {}) {
  const avant = bouton.innerHTML;
  bouton.disabled = true;
  bouton.classList.add('est-parti');
  bouton.innerHTML = `${icone('coche', 16)}<span>${esc(attente)}</span>`;
  try {
    return await faire();
  } catch (e) {
    bouton.disabled = false;
    bouton.classList.remove('est-parti');
    bouton.innerHTML = avant;
    signaler(e.detail || 'Pas envoyé : le serveur n’a pas répondu.');
    throw e;
  }
}

// Étape d'un écran à plusieurs temps : le contenu entre, il n'apparaît pas d'un bloc.
export function etape(hote, html) {
  hote.innerHTML = html;
  scrollTo(0, 0);
  [...hote.children].slice(0, 8).forEach((n, i) => animer(n, [
    { opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' },
  ], { ressort: 'doux', delay: i * 40, fill: 'backwards' }));
}

// Le lien d'évitement pointe vers #app, mais le routeur lit location.hash :
// on intercepte le clic pour déplacer le focus sans changer de route.
document.addEventListener('click', (e) => {
  if (!e.target.closest?.('.evitement')) return;
  e.preventDefault();
  document.getElementById('app')?.focus();
});
