/* Écran d'accueil : ce qu'il y a à faire, puis toutes les plantes par pièce. */

import * as api from '../lib/api.js';
import * as memoire from '../lib/memoire.js';
import { cascade, transposer } from '../lib/mouvement.js';
import { dateLongueFR, echeanceTexte, esc, icone, jaugeLumiere, chargement, erreur, agir,
         rappelArrosage, visuelPlante } from '../lib/ui.js';

const SAISONS = { ete: 'Été', hiver: 'Hiver' };

const NOMBRES = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept',
                 'huit', 'neuf', 'dix', 'onze', 'douze'];

const nombre = n => NOMBRES[n] || String(n);

const majuscule = s => s.charAt(0).toUpperCase() + s.slice(1);

// Écrire la phrase plutôt que compter : on retient « la Fittonia est à regarder
// depuis six jours », pas « 7 soins dus ». Seul l'arrosage a droit à cette phrase.
function phrase(eau) {
  const premier = eau[0];
  if (eau.length > 1) return `${majuscule(nombre(eau.length))} plantes à regarder.`;
  // Le même compte que la carte et la pastille : les jours depuis l'arrosage.
  if (premier.jours_depuis > 1) {
    return `Ça fait ${nombre(premier.jours_depuis)} jours pour ${premier.plante}.`;
  }
  return `${premier.plante} est à regarder.`;
}

// Ordre de mise en avant : oublié > à vérifier > le reste. Un autre soin dû
// (rotation, nettoyage…) ne fait pas monter une carte.
function rang(p) {
  const pr = p.prochain;
  if (!pr) return 2;
  if (pr.etat === 'oublie') return 0;
  if (pr.etat === 'a_verifier') return 1;
  return 2;
}

// `neutre` : vues colocs / archivées, où les rappels ne sont pas les nôtres.
function carte(p, neutre = false) {
  const pr = p.prochain;
  const rappel = !neutre && pr ? rappelArrosage(pr) : null;
  let etat, classe = '';
  if (neutre) {
    etat = `<p class="carte__etat">${esc(p.emplacement || p.piece || '')}</p>`;
  } else if (rappel) {
    etat = `<p class="carte__etat ${rappel.classe}">${esc(rappel.texte)}</p>`;
    if (rappel.etat === 'oublie') classe = 'carte--du';
  } else if (pr) {
    etat = `<p class="carte__etat ${pr.du ? 'est-doux' : ''}">${esc(pr.type_label)} · ${echeanceTexte(pr)}</p>`;
  } else {
    etat = '<p class="carte__etat">Rien de prévu</p>';
  }
  // Portrait détouré s'il existe, sinon dessin : onze clichés pris à la volée,
  // sur onze fonds différents, ne font pas une grille.
  return `
    <a class="carte ${classe}" href="#/plante/${p.id}" data-cle="plante:${p.id}">
      <div class="carte__scene${p.portrait ? ' carte__scene--portrait' : ''}">${visuelPlante(p, { carte: true })}</div>
      <div class="carte__pied">
        <p class="carte__nom">${esc(p.nom)}</p>
        ${jaugeLumiere(p.lumiere_besoin, { texte: false })}
        ${etat}
      </div>
    </a>`;
}

function bandeau(items, plantes) {
  // L'arrosage d'abord, les oubliées en tête ; le reste n'est jamais une alerte.
  const eau = items.filter(i => i.type === 'arrosage')
    .sort((a, b) => (b.etat === 'oublie') - (a.etat === 'oublie'));
  const autres = items.filter(i => i.type !== 'arrosage');
  const petits = autres.length === 1 ? 'Un petit soin quand tu veux.'
    : autres.length ? `${majuscule(nombre(autres.length))} petits soins quand tu veux.` : '';
  const toutFait = autres.length
    ? `<button class="bouton" data-tout-fait>${icone('coche', 18)}<span>Tout fait</span></button>`
    : '';
  if (!eau.length && autres.length) {
    return `
      <section class="alerte alerte--calme" data-cle="alerte">
        <div class="alerte__tete">
          <div>
            <p class="alerte__titre" data-cle="alerte-titre" data-fondu>Rien à regarder aujourd'hui.</p>
            <p class="alerte__sous">${petits}</p>
          </div>
          ${toutFait}
        </div>
      </section>`;
  }
  if (!items.length) {
    const suivante = plantes
      .filter(p => p.prochain)
      .sort((a, b) => a.prochain.due_le.localeCompare(b.prochain.due_le))[0];
    return `
      <section class="alerte alerte--calme" data-cle="alerte">
        <p class="alerte__titre" data-cle="alerte-titre" data-fondu>Rien à regarder aujourd'hui.</p>
        <p class="alerte__sous">${suivante
          ? `Ensuite : ${esc(suivante.prochain.type_label.toLowerCase())} ${
              esc(suivante.nom)}, ${echeanceTexte(suivante.prochain)}.`
          : 'Rien de prévu pour le moment.'}</p>
      </section>`;
  }
  return `
    <section class="alerte" data-cle="alerte">
      <p class="alerte__surtitre">À regarder</p>
      <div class="alerte__tete">
        <div>
          <p class="alerte__titre" data-cle="alerte-titre" data-fondu>${esc(phrase(eau))}</p>
          ${petits ? `<p class="alerte__sous">${petits}</p>` : ''}
        </div>
        ${toutFait}
      </div>
      <ul class="pastilles">
        ${eau.map(i => `
          <li data-cle="pastille:${i.plante_id}"><a class="pastille ${i.etat === 'oublie' ? 'pastille--retard' : ''}"
                 href="#/plante/${i.plante_id}">
            ${icone(i.type, 15)}<span>${esc(i.plante)}</span>
            ${i.etat === 'oublie' && i.jours_depuis != null ? `<em>${i.jours_depuis} j</em>` : ''}
          </a></li>`).join('')}
      </ul>
    </section>`;
}

function section(piece, liste, neutre = false) {
  // Le « tout cocher » ne couvre jamais l'arrosage : on compte à part ce qui
  // est à regarder, sans bouton.
  const dus = neutre ? 0 : liste.filter(p => p.prochain && p.prochain.du
    && p.prochain.type !== 'arrosage').length;
  const aRegarder = neutre ? 0 : liste.filter(p => p.prochain && p.prochain.type === 'arrosage'
    && ['a_verifier', 'oublie'].includes(p.prochain.etat)).length;
  liste = liste.slice().sort((a, b) => neutre ? 0 : rang(a) - rang(b));
  return `
    <section class="piece" data-cle="piece:${esc(piece)}">
      <div class="piece__tete">
        <h2 class="piece__nom">${esc(piece)}</h2>
        ${dus
          ? `<button class="lien-action" data-piece="${esc(piece)}">
               ${dus} petit${dus > 1 ? 's' : ''} soin${dus > 1 ? 's' : ''} · tout cocher</button>`
          : aRegarder
            ? `<span class="piece__calme">${aRegarder} à regarder</span>`
            : `<span class="piece__calme">${liste.length} plante${liste.length > 1 ? 's' : ''}</span>`}
      </div>
      <div class="grille">${liste.map(p => carte(p, neutre)).join('')}</div>
    </section>`;
}

// Les pièces des colocs : repliées par défaut, sous mes plantes. Leurs plantes
// restent à portée (pour les dépanner) sans jamais réclamer d'attention — pas
// de rappel, pas de tri par urgence, et rien dans le bandeau du haut.
const CLE_OUVERTES = 'pousse.pieces-colocs-ouvertes';

function piecesOuvertes() {
  try { return new Set(JSON.parse(localStorage.getItem(CLE_OUVERTES)) || []); }
  catch { return new Set(); }
}

// La grille d'une pièce repliée n'est construite qu'à la première ouverture :
// quatre dessins vectoriels que personne ne regarde coûtaient 400 nœuds SVG.
function sectionColoc(piece, liste, ouvertes) {
  const n = liste.length;
  const ouverte = ouvertes.has(piece);
  return `
    <details class="piece piece--coloc" data-cle="coloc:${esc(piece)}" data-piece-coloc="${esc(piece)}"${
      ouverte ? ' open' : ''}>
      <summary class="piece__tete">
        <h2 class="piece__nom">${esc(piece)}</h2>
        <span class="piece__calme">${n} plante${n > 1 ? 's' : ''} · colocs
          <span class="piece__chevron" aria-hidden="true">${icone('retour', 14)}</span></span>
      </summary>
      <div class="grille">${ouverte ? liste.map(p => carte(p, true)).join('') : ''}</div>
    </details>`;
}

function ordrePieces(plantes) {
  const connues = api.PIECES_ORDRE.filter(p => plantes.some(x => x.piece === p));
  const autres = [...new Set(plantes.map(p => p.piece))].filter(p => !connues.includes(p));
  return [...connues, ...autres];
}

// La vue vit dans le hash (#/?vue=colocs) : le routeur ignore la query et
// retombe sur l'accueil, et le bouton retour du téléphone revient tout seul.
const TITRES = { moi: 'Mes plantes', colocs: 'Plantes des colocs', archivees: 'Archivées' };

function vueCourante() {
  const v = new URLSearchParams((location.hash.split('?')[1]) || '').get('vue');
  return v in TITRES ? v : 'moi';
}

/* ---------- données : le cache d'abord, le réseau ensuite ---------- */

const cleVue = v => `plantes:${v}`;

function clesDe(vue) {
  const cles = ['aujourdhui', cleVue(vue)];
  if (vue === 'moi') cles.push(cleVue('colocs'), cleVue('archivees'));
  return cles;
}

function chargerCle(cle, opts) {
  if (cle === 'aujourdhui') return memoire.charger(cle, () => api.aujourdhui(), opts);
  const vue = cle.split(':')[1];
  const requete = memoire.charger(cle, () => api.plantes(vue), opts);
  // Les compteurs du bas : leur échec ne doit pas casser l'accueil.
  return vue === 'moi' || vue === vueCourante() ? requete : requete.catch(() => []);
}

const relire = (vue, opts) => Promise.all(clesDe(vue).map(c => chargerCle(c, opts)));

// Après une écriture : l'accueil doit être juste quand on y revient, même masqué.
export function rafraichirCollection() {
  return relire('moi', { forcer: true });
}

/* ---------- préchargement ---------- */

const images = new Set();

function chargerImage(src) {
  if (!src || images.has(src)) return;
  images.add(src);
  new Image().src = src;
}

// Quand le doigt se pose sur une plante : ~100 ms d'avance sur le relâcher.
export function precharger(id) {
  const cle = `plante:${id}`;
  if (!memoire.recent(cle, 20000)) memoire.charger(cle, () => api.plante(id)).catch(() => {});
  chargerImage((memoire.lire(cleVue('moi')) || []).find(p => p.id === Number(id))?.portrait);
}

// Au repos, une à une : ouvrir n'importe quelle fiche devient instantané.
function prechargerTout(plantes) {
  if (matchMedia('(prefers-reduced-data: reduce)').matches) return;
  const file = plantes.slice();
  const suivante = () => {
    const p = file.shift();
    if (!p) return;
    chargerImage(p.portrait);
    if (!memoire.recent(`plante:${p.id}`, 60000)) {
      memoire.charger(`plante:${p.id}`, () => api.plante(p.id)).catch(() => {});
    }
    setTimeout(() => (window.requestIdleCallback || setTimeout)(suivante), 150);
  };
  setTimeout(suivante, 400);
}

/* ---------- écran ---------- */

let sequence = 0;
let dejaPrecharge = false;
let signature = null;
let vueRendue = null;

function rendre(hote, vue, [jour, plantes, colocs = [], archivees = []]) {
  const neutre = vue !== 'moi';
  const empreinte = JSON.stringify([vue, jour, plantes, colocs, archivees]);
  if (empreinte === signature) return;
  const memeVue = vueRendue === vue && !hote.querySelector('.skel') && hote.children.length;
  const entrer = hote.querySelector('.skel') || (hote.children.length && vueRendue !== vue);
  signature = empreinte;
  vueRendue = vue;

  // Ordre des pièces figé, même quand rien n'y est dû : on veut retrouver une
  // plante là où on l'a vue hier, pas la chercher dans une grille qui danse.
  const pieces = ordrePieces(plantes);
  const nbPieces = pieces.length;
  const ouvertes = piecesOuvertes();

  const liens = [
    archivees.length ? `<a href="#/?vue=archivees">Archivées (${archivees.length})</a>` : '',
  ].filter(Boolean).join('');

  const html = `
    <header class="entete" data-cle="entete">
      <p class="entete__date">${dateLongueFR(jour.date)}${
        jour.saison ? ` · ${SAISONS[jour.saison] || jour.saison}` : ''}</p>
      <h1 class="entete__titre">${TITRES[vue]}</h1>
    </header>
    ${neutre ? '' : bandeau(jour.items, plantes)}
    ${neutre && !plantes.length ? '<p class="prose prose--vide">Rien ici pour l’instant.</p>' : ''}
    ${pieces.map(p => section(p, plantes.filter(x => x.piece === p), neutre)).join('')}
    ${neutre ? '' : ordrePieces(colocs)
      .map(p => sectionColoc(p, colocs.filter(x => x.piece === p), ouvertes)).join('')}
    ${neutre ? '' : `<a class="bouton bouton--plein bouton--ajout" href="#/ajouter" data-cle="ajout">
      ${icone('plus', 18)}<span>Ajouter une plante</span></a>`}
    ${neutre
      ? '<p class="liens-vues"><a href="#/">← Mes plantes</a></p>'
      : (liens ? `<p class="liens-vues" data-cle="liens">${liens}</p>` : '')}
    <p class="pied" data-cle="pied">${plantes.length} plante${plantes.length > 1 ? 's' : ''} · ${
      nbPieces} pièce${nbPieces > 1 ? 's' : ''}</p>`;

  if (memeVue) transposer(hote, () => { hote.innerHTML = html; });
  else {
    hote.innerHTML = html;
    if (entrer) cascade(hote.children);
  }

  // Retenir quelles pièces de colocs sont dépliées : confort par appareil,
  // l'accueil fonctionne pareil si le stockage est indisponible.
  hote.querySelectorAll('[data-piece-coloc]').forEach(d => {
    const piece = d.dataset.pieceColoc;
    // En capture : la grille doit exister avant que le dépliage la mesure.
    d.addEventListener('click', () => {
      const grille = d.querySelector('.grille');
      if (!grille.children.length) {
        grille.innerHTML = colocs.filter(x => x.piece === piece).map(p => carte(p, true)).join('');
      }
    }, { capture: true });
    d.addEventListener('toggle', () => {
      const s = piecesOuvertes();
      d.open ? s.add(piece) : s.delete(piece);
      try { localStorage.setItem(CLE_OUVERTES, JSON.stringify([...s])); } catch { /* privé */ }
    });
  });

  // Le bouton dit « noté » tout de suite ; la grille suit à la réponse.
  const rejouer = async (bouton, fn) => {
    try { await agir(bouton, fn); } catch { return; }
    const frais = await rafraichirCollection().catch(() => null);
    if (frais) rendre(hote, vueRendue, frais);
  };
  hote.querySelector('[data-tout-fait]')
    ?.addEventListener('click', ev => rejouer(ev.currentTarget, () => api.toutFait()));
  hote.querySelectorAll('[data-piece]').forEach(b =>
    b.addEventListener('click', () => rejouer(b, () => api.toutFait(b.dataset.piece))));
}

export default async function accueil(hote) {
  const moi = ++sequence;
  const vue = vueCourante();
  const cles = clesDe(vue);
  const cache = cles.map(c => memoire.lire(c));
  const complet = cache.every(v => v !== undefined);
  const reseau = relire(vue);

  if (complet) {
    try { rendre(hote, vue, cache); }
    catch { cles.forEach(memoire.oublier); signature = null; }   // cache d'une ancienne forme
  } else if (vueRendue !== vue) {
    signature = null;
    chargement(hote, 'grille');
  }

  const fin = reseau.then(frais => {
    if (moi !== sequence) return;
    rendre(hote, vue, frais);
    if (vue === 'moi' && !dejaPrecharge) {
      dejaPrecharge = true;
      prechargerTout(frais[1]);
    }
  }).catch(e => {
    if (moi !== sequence || complet) return;  // on garde ce qu'on a : mieux qu'un écran d'erreur
    signature = null; vueRendue = null;
    erreur(hote, `Le serveur n'a pas répondu (${e.message}).`, () => accueil(hote));
  });
  return complet ? undefined : fin;
}
