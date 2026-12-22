/* Routeur et transitions. L'accueil n'est jamais détruit : il est masqué, avec
 * ses images décodées et son défilement, et le retour y est instantané. Les
 * autres écrans vivent dans un hôte jetable. Chaque navigation prend un jeton :
 * après un `await`, celle qui n'est plus la dernière s'efface sans rien toucher.
 */

import accueil, { precharger } from './ecrans/accueil.js';
import ecranPlante, { portraitDeFiche, entreeFiche, consommerGlissement } from './ecrans/plante.js';
import { MOCK } from './lib/api.js';
import { animer, arreterVol, attendre, cascade, estVisible, SORTIE, vol } from './lib/mouvement.js';

const HOTE = document.getElementById('app');
HOTE.innerHTML = '<div id="ecran-accueil"></div><div id="ecran-page" hidden></div>';
const ACCUEIL = HOTE.firstElementChild;
const PAGE = HOTE.lastElementChild;
const ATTENTE_MAX = 350;
const ATTENTE_IMAGE = 150;

history.scrollRestoration = 'manual';

let jeton = 0;
let courant = null;
let scrollAccueil = 0;

function lireRoute() {
  const route = (location.hash || '#/').slice(1);
  const fiche = route.match(/^\/plante\/(\d+)/);
  const docteur = route.match(/^\/docteur\/(\d+)/);
  if (fiche) return { type: 'plante', id: fiche[1] };
  if (docteur) return { type: 'docteur', id: docteur[1] };
  if (route.startsWith('/ajouter')) return { type: 'ajouter' };
  return { type: 'accueil' };
}

// L'écran qui part reste figé à sa place pendant que le nouveau défile déjà en haut.
function figer(n) {
  const r = n.getBoundingClientRect();
  Object.assign(n.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`,
    width: `${r.width}px`, zIndex: 2, pointerEvents: 'none' });
}
function defiger(n) {
  n.getAnimations().forEach(a => a.cancel());
  for (const p of ['position', 'left', 'top', 'width', 'zIndex', 'pointerEvents']) n.style[p] = '';
}

async function sortir(n) {
  figer(n);
  try { await animer(n, [{ opacity: 1 }, { opacity: 0 }], SORTIE).finished; } catch { /* annulée */ }
}

function visuelDeCarte(id) {
  return ACCUEIL.querySelector(`[data-cle="plante:${id}"] .portrait, [data-cle="plante:${id}"] .illus`);
}

// Écrans à étapes (ajout, docteur) : chargés seulement quand on y va.
async function rendrePage(route) {
  if (route.type === 'plante') return ecranPlante(PAGE, route.id);
  if (route.type === 'docteur') return (await import('./ecrans/docteur.js')).default(PAGE, route.id);
  return (await import('./ecrans/ajouter.js')).default(PAGE);
}

async function versAccueil(moi, avant) {
  const depuisFiche = avant?.type === 'plante' ? avant.id : null;
  const portrait = depuisFiche && portraitDeFiche(PAGE);
  // Une fiche à plat (défilée plus bas) n'a plus son portrait à l'écran.
  const volable = estVisible(portrait);
  accueil(ACCUEIL);
  if (moi !== jeton) return;

  if (avant && avant.type !== 'accueil') {
    figer(PAGE);
    ACCUEIL.hidden = false;
    scrollTo(0, scrollAccueil);
    const carte = visuelDeCarte(depuisFiche);
    if (volable && estVisible(carte)) vol(portrait, carte);
    animer(ACCUEIL, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    const partie = animer(PAGE, [{ opacity: 1 }, { opacity: 0 }], SORTIE);
    try { await partie.finished; } catch { /* annulée */ }
    if (moi !== jeton) return;
    defiger(PAGE);
    PAGE.hidden = true;
    PAGE.innerHTML = '';
  } else if (!avant) {
    ACCUEIL.hidden = false;
  }
}

async function versPage(moi, route, avant) {
  // Le fond ne se vide jamais : l'ancien écran reste là tant que le nouveau n'a
  // pas de quoi s'afficher, et jamais plus de 350 ms.
  const depuisAccueil = avant?.type === 'accueil';
  const glisse = consommerGlissement();
  if (avant && !depuisAccueil && !glisse) {
    await sortir(PAGE);
    if (moi !== jeton) return;
    PAGE.hidden = true;
    defiger(PAGE);
  }
  const hotePret = rendrePage(route);
  await Promise.race([hotePret, attendre(ATTENTE_MAX)]);
  if (moi !== jeton) return;
  // Le vol a besoin de la taille du portrait : un court délai pour le décoder.
  const image = route.type === 'plante' && portraitDeFiche(PAGE);
  if (depuisAccueil && image?.tagName === 'IMG' && !image.complete) {
    await Promise.race([image.decode().catch(() => {}), attendre(ATTENTE_IMAGE)]);
    if (moi !== jeton) return;
  }

  if (depuisAccueil) {
    scrollAccueil = scrollY;
    figer(ACCUEIL);
    PAGE.hidden = false;
    scrollTo(0, 0);
    const carte = route.type === 'plante' && visuelDeCarte(route.id);
    const portrait = route.type === 'plante' && portraitDeFiche(PAGE);
    if (estVisible(carte) && portrait) vol(carte, portrait, { fondreAvant: 230 });
    animer(ACCUEIL, [{ opacity: 1 }, { opacity: 0 }], SORTIE).finished.then(() => {
      if (moi !== jeton) return;
      defiger(ACCUEIL);
      ACCUEIL.hidden = true;
    }).catch(() => {});
  } else {
    PAGE.hidden = false;
    // Y compris après une navigation interrompue avant d'avoir masqué l'accueil.
    ACCUEIL.hidden = true;
    scrollTo(0, 0);
  }

  if (route.type === 'plante') entreeFiche(PAGE, { glisse });
  else if (avant) cascade(PAGE.children);
}

async function router() {
  const moi = ++jeton;
  const route = lireRoute();
  const avant = courant;
  courant = route;
  arreterVol();
  defiger(ACCUEIL);
  defiger(PAGE);
  if (avant?.type === 'accueil' && route.type === 'accueil') scrollTo(0, 0);
  if (avant?.type === 'accueil' && route.type !== 'accueil') scrollAccueil = scrollY;
  document.body.dataset.ecran = (route.type === 'plante' || route.type === 'docteur') ? 'plante'
    : (route.type === 'ajouter' ? 'ajouter' : 'accueil');
  if (route.type === 'accueil') await versAccueil(moi, avant);
  else await versPage(moi, route, avant);
}

addEventListener('hashchange', router);
if (MOCK) document.body.dataset.mock = 'oui';

// Dès que le doigt se pose : la fiche et son portrait partent avant le relâcher.
addEventListener('pointerdown', ev => {
  const lien = ev.target.closest?.('a[href^="#/plante/"]');
  if (lien) precharger(lien.getAttribute('href').split('/').pop());
}, { passive: true, capture: true });

router();
