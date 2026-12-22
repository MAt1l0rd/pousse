/* Fiche d'une plante : qui elle est, ce qu'elle attend, et ce qu'on lui a fait. */

import * as api from '../lib/api.js';
import * as memoire from '../lib/memoire.js';
import {
  animer, cascade, fondreImages, geste, montrerFeuille, projeter, reduit, ressort, RESSORTS, tracer, transposer,
} from '../lib/mouvement.js';
import {
  agir, courbe, dateFR, depuis, echeanceTexte, esc, icone, jaugeLumiere, jourCourant,
  chargement, erreur, rappelArrosage, signaler, visuelPlante,
} from '../lib/ui.js';

// Passer d'une plante à l'autre a déjà joué sa sortie au doigt : le routeur ne
// la rejoue pas par-dessus.
let glissementFait = false;
export function consommerGlissement() {
  const fait = glissementFait;
  glissementFait = false;
  return fait;
}

export const portraitDeFiche = hote => hote.querySelector('.fond__illus .portrait, .fond__illus .illus');

// L'arrivée sur une fiche : le titre et la lame montent, une seule fois.
export function entreeFiche(hote, { glisse = false } = {}) {
  const fond = hote.querySelector('.fond');
  // Au glisser, le portrait est déjà à sa place : seul le texte arrive.
  if (fond && !glisse) animer(fond, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out', delay: 170, fill: 'backwards' });
  const corps = hote.querySelector('.fiche__corps');
  if (corps) animer(corps, [{ transform: 'translateY(36px)' }, { transform: 'none' }], { ressort: 'doux' });
  cascade([hote.querySelector('.fiche__barre'), hote.querySelector('.fiche__titre'),
           ...(corps?.children || [])].filter(Boolean), { pas: 32, dy: 6, max: 7 });
  tracer(hote);
}

const TYPES_JOURNAL = [
  ['arrosage', 'Arroser'], ['fertilisation', 'Fertiliser'], ['rotation', 'Tourner'],
  ['nettoyage', 'Nettoyer'], ['rempotage', 'Rempoter'], ['observation', 'Observation'],
];

const MATIERES = [
  ['terre_cuite', 'Terre cuite'], ['plastique', 'Plastique'],
  ['ceramique', 'Céramique vernissée'], ['metal', 'Métal'], ['suspendu', 'Suspendu'],
];

const SYMPTOMES = [
  ['feuilles-jaunes', 'Feuilles jaunes'], ['taches', 'Taches'],
  ['feuilles-seches', 'Feuilles sèches'], ['nouvelles-pousses', 'Nouvelles pousses'],
];

const LIBELLE_SYMPTOME = Object.fromEntries(SYMPTOMES);

const MESURES = [
  ['hauteur_cm', 'Hauteur', 'cm'], ['feuilles', 'Feuilles', ''],
];

/* ---------- morceaux de la fiche ---------- */

// « Monstera adansonii » sous « Monstera adansonii » n'apprend rien : on ne
// garde que ce qui diffère du nom déjà affiché.
function sousTitre(p) {
  return [p.espece, p.nom_fr]
    .filter((x, i, tous) => x && x !== p.nom && tous.indexOf(x) === i)
    .join(' · ');
}

// La plante DEMANDE une lumière, son coin en REÇOIT une autre : ce sont deux
// grandeurs différentes. Étiquetées toutes les deux « Lumière », elles se
// lisaient comme une contradiction — « jamais de soleil direct » juste à côté
// de « Forte (soleil direct) ». Le titre dit maintenant de quoi on parle, et
// l'écart entre les deux devient une information au lieu d'un défaut.
function coinTropFort(p) {
  const r = (p.lumiere_besoin && p.lumiere_besoin.restriction) || '';
  return /soleil/i.test(r) && /Forte/i.test(p.emplacement_lumiere || '');
}

function attributs(p) {
  const arrosage = p.soins.find(s => s.type === 'arrosage');
  const excessif = coinTropFort(p);
  const cases = [
    ['arrosage', 'Eau', arrosage ? `tous les ${arrosage.intervalle_jours} j` : '—', false],
    ['observation', 'Son coin', p.emplacement_lumiere || '—', excessif],
    ['rempotage', 'Pot', p.pot || '—', false],
    ['fertilisation', 'Animaux', p.toxique_animaux ? 'toxique' : 'sans risque', false],
  ];
  return `<div class="attributs">${cases.map(([ic, titre, valeur, alerte]) => `
    <div class="attribut${alerte ? ' attribut--alerte' : ''}">
      <span class="attribut__ic">${icone(ic, 18)}</span>
      <span class="attribut__titre">${titre}</span>
      <span class="attribut__valeur">${esc(valeur)}</span>
      ${alerte ? '<span class="attribut__note">trop fort pour elle</span>' : ''}
    </div>`).join('')}</div>`;
}

function calcul(soin) {
  if (!soin.calcul || soin.calcul.length < 2) return '';
  return `<details class="calcul">
    <summary>D'où sortent ces ${soin.intervalle_jours} jours ?</summary>
    <ul>${soin.calcul.map(c =>
      `<li><span>${esc(c.libelle)}</span><b>${esc(c.valeur)}</b></li>`).join('')}</ul>
  </details>`;
}

// Le bloc arrosage ne dit jamais « arrose » : l'app ne voit pas la terre. Elle
// rappelle depuis quand, et laisse répondre « arrosée » ou « pas encore sèche »
// (ce second cas est une donnée : il allonge le rythme appris).
function soinArrosage(s) {
  const rappel = rappelArrosage(s);
  const attention = rappel && (rappel.etat === 'a_verifier' || rappel.etat === 'oublie');
  const classe = rappel && rappel.etat === 'oublie' ? 'est-du'
    : (rappel && rappel.classe === 'est-doux' ? 'est-doux' : '');
  // Le nombre d'arrosages vient du libellé du calcul (« ton rythme (N arrosages) »).
  const n = /\((\d+)/.exec((s.calcul && s.calcul[0] && s.calcul[0].libelle) || '')?.[1];
  const explication = s.source === 'appris'
    ? `Rythme appris sur tes ${n ? n + ' ' : ''}derniers arrosages`
    : 'Estimation, l’app apprendra ton rythme après 3 arrosages notés';
  return `
      <li class="soin ${classe}" data-cle="soin:${s.type}">
        <span class="soin__ic">${icone(s.type, 19)}</span>
        <div class="soin__corps">
          <p class="soin__nom">${esc(s.type_label)}</p>
          <p class="soin__quand">${rappel ? esc(rappel.texte) : echeanceTexte(s)}${
            s.dernier_le ? ` · dernier ${depuis(s.dernier_le)}` : ' · jamais fait'}</p>
          <p class="soin__explique">${explication}</p>
          ${calcul(s)}
          ${attention ? `<div class="soin__actions">
            <button class="bouton bouton--petit" data-fait="arrosage">
              ${icone('coche', 16)}<span>Arrosée</span></button>
            <button class="bouton bouton--petit" data-verif>
              <span>Pas encore sèche</span></button>
          </div>` : `<button class="lien-discret" data-fait="arrosage">Noter un arrosage</button>`}
        </div>
      </li>`;
}

function soins(p) {
  const ordre = p.soins.slice().sort((a, b) => a.due_le.localeCompare(b.due_le));
  return `<section class="bloc">
    <h2 class="bloc__titre">Prochains soins</h2>
    <ul class="soins">${ordre.map(s => s.type === 'arrosage' ? soinArrosage(s) : `
      <li class="soin ${s.du ? 'est-doux' : ''}" data-cle="soin:${s.type}">
        <span class="soin__ic">${icone(s.type, 19)}</span>
        <div class="soin__corps">
          <p class="soin__nom">${esc(s.type_label)}</p>
          <p class="soin__quand">${echeanceTexte(s)}${
            s.dernier_le ? ` · dernier ${depuis(s.dernier_le)}` : ' · jamais fait'}</p>
          ${calcul(s)}
        </div>
        <button class="bouton bouton--petit" data-fait="${s.type}">
          ${icone('coche', 16)}<span>Fait</span></button>
      </li>`).join('')}</ul>
  </section>`;
}

function entretien(p) {
  const morceaux = [
    ['Arrosage', p.arrosage_comment], ['Lumière', p.lumiere_texte], ['Note', p.notes],
  ].filter(([, t]) => t);
  if (!morceaux.length) return '';
  return `<section class="bloc">
    <h2 class="bloc__titre">Entretien</h2>
    ${morceaux.map(([t, texte]) =>
      `<p class="prose"><b>${t}.</b> ${esc(texte)}</p>`).join('')}
  </section>`;
}

// La courbe n'apparaît qu'à partir de deux mesures : une seule ne raconte rien.
function croissance(p) {
  const blocs = MESURES.map(([champ, libelle, unite]) => {
    const pts = p.journal
      .filter(e => e.mesures && e.mesures[champ] != null)
      .map(e => ({ date: e.date, valeur: e.mesures[champ], libelle }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (pts.length < 2) return '';
    const delta = pts.at(-1).valeur - pts[0].valeur;
    return `<div class="mesure">
      <p class="mesure__tete"><span>${libelle}</span>
        <b>${pts.at(-1).valeur}${unite ? ' ' + unite : ''}</b></p>
      ${courbe(pts)}
      <p class="mesure__pied">${delta >= 0 ? '+' : ''}${delta}${unite ? ' ' + unite : ''}
        depuis ${dateFR(pts[0].date)}</p>
    </div>`;
  }).filter(Boolean);
  if (!blocs.length) return '';
  return `<section class="bloc">
    <h2 class="bloc__titre">Croissance</h2>
    <div class="mesures">${blocs.join('')}</div>
  </section>`;
}

function entree(e) {
  const mesures = e.mesures
    ? MESURES.filter(([c]) => e.mesures[c] != null)
        .map(([c, l, u]) => `<span class="puce">${l} ${e.mesures[c]}${u ? ' ' + u : ''}</span>`)
        .join('')
    : '';
  return `<li class="entree" data-entree="${e.id}" data-cle="entree:${e.id}">
    <span class="entree__ic">${icone(e.type, 17)}</span>
    <div class="entree__corps">
      <p class="entree__tete">
        <b>${esc(e.type_label)}</b>
        <span>${dateFR(e.date)} · ${depuis(e.date)}</span>
      </p>
      ${e.note ? `<p class="entree__note">${esc(e.note)}</p>` : ''}
      ${(e.symptomes || []).length || mesures ? `<p class="puces">
        ${(e.symptomes || []).map(s =>
          `<span class="puce puce--symptome">${esc(LIBELLE_SYMPTOME[s] || s)}</span>`).join('')}
        ${mesures}</p>` : ''}
      ${(e.photos || []).length ? `<div class="pellicule">${e.photos.map(src =>
        `<img src="${esc(src)}" alt="" loading="lazy">`).join('')}</div>` : ''}
    </div>
    <span class="entree__actions">
      <button class="ic-bouton" data-modifier="${e.id}" aria-label="Modifier">${icone('crayon', 16)}</button>
      <button class="ic-bouton" data-supprimer="${e.id}" aria-label="Supprimer">${icone('corbeille', 16)}</button>
    </span>
  </li>`;
}

function journal(p) {
  return `<section class="bloc">
    <div class="bloc__tete">
      <h2 class="bloc__titre">Journal</h2>
      <button class="bouton bouton--petit" data-ajouter>${icone('plus', 16)}<span>Ajouter</span></button>
    </div>
    ${p.journal.length
      ? `<ul class="journal">${p.journal.map(entree).join('')}</ul>`
      : `<p class="prose prose--vide">Rien de noté pour l'instant. La première entrée
         peut être un simple « arrosé aujourd'hui ».</p>`}
  </section>`;
}

/* ---------- feuille « où est cette plante » ---------- */

const ORIENTATIONS = ['sud', 'sud-ouest', 'sud-est', 'ouest', 'est',
                      'nord-ouest', 'nord-est', 'nord'];

function feuilleLieu(p, lieux) {
  const actuel = lieux.find(l => l.nom === p.emplacement && l.piece === p.piece);
  const parPiece = new Map();
  for (const l of lieux) {
    if (!parPiece.has(l.piece)) parPiece.set(l.piece, []);
    parPiece.get(l.piece).push(l);
  }
  return `<div class="voile" data-voile>
    <form class="feuille" data-formulaire>
      <div class="feuille__tete">
        <h2>Où est ${esc(p.nom)} ?</h2>
        <button type="button" class="ic-bouton" data-fermer aria-label="Fermer">
          ${icone('fermer', 18)}</button>
      </div>

      ${lieux.length ? `<fieldset class="champ">
        <legend>Emplacements</legend>
        <div class="lieux">${[...parPiece].map(([piece, liste]) => `
          <p class="lieux__piece">${esc(piece)}</p>
          ${liste.map(l => `<label class="lieux__choix">
            <input type="radio" name="emplacement" value="${esc(l.cle)}"
              ${actuel && actuel.cle === l.cle ? 'checked' : ''}>
            <span class="lieux__nom">${esc(l.nom)}</span>
            <span class="lieux__lum">${esc(l.lumiere_label)}</span>
          </label>`).join('')}`).join('')}
        </div>
      </fieldset>` : '<p class="vide">Aucun emplacement enregistré pour l’instant.</p>'}

      <details class="champ" ${lieux.length ? '' : 'open'}>
        <summary>Nouvel emplacement</summary>
        <label class="champ"><span>Pièce</span>
          <input name="n_piece" list="pieces-connues" placeholder="Salon" autocomplete="off">
          <datalist id="pieces-connues">${[...parPiece.keys()]
            .map(x => `<option value="${esc(x)}">`).join('')}</datalist>
        </label>
        <label class="champ"><span>Nom de l’endroit</span>
          <input name="n_nom" placeholder="Étagère près de la porte" autocomplete="off">
        </label>
        <div class="duo">
          <label><span>Fenêtre la plus proche</span>
            <select name="n_orientation">
              <option value="">—</option>
              ${ORIENTATIONS.map(o => `<option value="${o}">${o}</option>`).join('')}
            </select></label>
          <label><span>Distance (m)</span>
            <input type="number" name="n_distance" min="0" step="0.5"
              placeholder="1" inputmode="decimal"></label>
        </div>
        <label class="chip chip--seul">
          <input type="checkbox" name="n_voilage"><span>Voilage ou store</span></label>
        <p class="aide">L’orientation et la distance servent à estimer la lumière,
          qui règle les intervalles d’arrosage. Une approximation suffit.</p>
      </details>

      <button class="bouton bouton--plein" type="submit">Déplacer ici</button>
    </form>
  </div>`;
}

/* ---------- feuille « modifier la plante » ---------- */

// Valeurs brutes de `edition` si l'API les donne ; sinon (mock) ce qu'on sait.
function feuilleEdition(p) {
  const e = p.edition || { nom: p.nom, pot_diametre_cm: null, pot_matiere: 'plastique',
                           pot_drainage: true, notes: p.notes || '', responsable: 'moi' };
  return `<div class="voile" data-voile>
    <form class="feuille" data-formulaire>
      <div class="feuille__tete">
        <h2>Modifier ${esc(p.nom)}</h2>
        <button type="button" class="ic-bouton" data-fermer aria-label="Fermer">
          ${icone('fermer', 18)}</button>
      </div>

      <label class="champ"><span>Nom</span>
        <input name="nom" value="${esc(e.nom || '')}" required autocomplete="off"></label>

      <div class="duo">
        <label><span>Diamètre du pot (cm)</span>
          <input type="number" name="pot_diametre_cm" min="1" step="0.5"
            value="${e.pot_diametre_cm ?? ''}" inputmode="decimal"></label>
        <label><span>Matière</span>
          <select name="pot_matiere">${MATIERES.map(([v, l]) => `
            <option value="${v}" ${e.pot_matiere === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select></label>
      </div>
      <label class="chip chip--seul">
        <input type="checkbox" name="pot_drainage" ${e.pot_drainage ? 'checked' : ''}>
        <span>Le pot a un trou de drainage</span></label>

      <label class="champ"><span>Notes <i>facultatif</i></span>
        <textarea name="notes" rows="2">${esc(e.notes || '')}</textarea></label>

      <fieldset class="champ">
        <legend>Qui s’en occupe ?</legend>
        <div class="chips" role="radiogroup" aria-label="Qui s’en occupe ?">${[['moi', 'Moi'], ['coloc', 'Un·e coloc']].map(([v, l]) => `
          <label class="chip"><input type="radio" name="responsable" value="${v}"
            ${(e.responsable || 'moi') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}
        </div>
      </fieldset>

      <label class="champ"><span>Photo détourée <i>facultatif</i></span>
        <input type="file" name="portrait" accept="image/png,image/*">
        <p class="aide">Sur l’iPhone : photo de côté devant un mur uni, appui long sur la
          plante → Partager → Enregistrer l’image, puis choisis-la ici.</p>
      </label>
      <p class="champ-erreur" data-erreur hidden></p>
      ${p.portrait ? '<button type="button" class="lien-discret" data-sans-portrait>Revenir au dessin</button>' : ''}

      <button class="bouton bouton--plein" type="submit">Enregistrer</button>
      <button type="button" class="lien-discret lien-danger" data-archiver>
        Retirer de ma collection</button>
    </form>
  </div>`;
}

/* ---------- feuille d'ajout / correction ---------- */

function feuille(existante) {
  const e = existante || { type: 'arrosage', date: jourCourant(), note: '',
                           symptomes: [], mesures: null };
  const m = e.mesures || {};
  return `<div class="voile" data-voile>
    <form class="feuille" data-formulaire>
      <div class="feuille__tete">
        <h2>${existante ? 'Corriger l’entrée' : 'Ajouter au journal'}</h2>
        <button type="button" class="ic-bouton" data-fermer aria-label="Fermer">
          ${icone('fermer', 18)}</button>
      </div>

      <fieldset class="champ">
        <legend>Quoi</legend>
        <div class="chips" role="radiogroup" aria-label="Quoi">${TYPES_JOURNAL.map(([v, l]) => `
          <label class="chip"><input type="radio" name="type" value="${v}"
            ${e.type === v ? 'checked' : ''}>${icone(v, 15)}<span>${l}</span></label>`).join('')}
        </div>
      </fieldset>

      <label class="champ"><span>Quand</span>
        <input type="date" name="date" value="${e.date}" max="${jourCourant()}" required>
      </label>

      <label class="champ"><span>Note <i>facultatif</i></span>
        <textarea name="note" rows="2" placeholder="Ce que tu veux te rappeler…">${esc(e.note || '')}</textarea>
      </label>

      <fieldset class="champ">
        <legend>Ce que tu observes <i>facultatif</i></legend>
        <div class="chips">${SYMPTOMES.map(([v, l]) => `
          <label class="chip"><input type="checkbox" name="symptomes" value="${v}"
            ${(e.symptomes || []).includes(v) ? 'checked' : ''}><span>${l}</span></label>`).join('')}
        </div>
      </fieldset>

      <fieldset class="champ">
        <legend>Mesures <i>facultatif</i></legend>
        <div class="duo">${MESURES.map(([c, l, u]) => `
          <label><span>${l}${u ? ` (${u})` : ''}</span>
            <input type="number" name="${c}" min="0" step="1" value="${m[c] ?? ''}"
              inputmode="numeric"></label>`).join('')}
        </div>
      </fieldset>

      ${existante ? '' : `<label class="champ"><span>Photo <i>facultatif</i></span>
        <input type="file" name="photo" accept="image/*"></label>`}

      <button class="bouton bouton--plein" type="submit">
        ${existante ? 'Enregistrer' : 'Ajouter au journal'}</button>
    </form>
  </div>`;
}

function lire(form) {
  const d = new FormData(form);
  const mesures = {};
  for (const [champ] of MESURES) {
    const v = d.get(champ);
    if (v !== '' && v != null) mesures[champ] = Number(v);
  }
  return {
    type: d.get('type'), date: d.get('date'),
    note: (d.get('note') || '').trim() || null,
    symptomes: d.getAll('symptomes'),
    mesures: Object.keys(mesures).length ? mesures : null,
  };
}

/* ---------- écran ---------- */

let sequence = 0;
let empreinte = null;
const ecran = { abandon: null };

const chargerFiche = (id, opts) => memoire.charger(`plante:${id}`, () => api.plante(id), opts);
const chargerListe = () => memoire.charger('plantes:moi', () => api.plantes()).catch(() => []);

export default async function ecranPlante(hote, id) {
  const moi = ++sequence;
  empreinte = null;
  const enCache = memoire.lire(`plante:${id}`);
  const reseau = Promise.all([chargerFiche(id), chargerListe()]);

  if (enCache) {
    try { afficher(hote, id, enCache, memoire.lire('plantes:moi') || []); }
    catch { memoire.oublier(`plante:${id}`); }
    // Revérifier sans rien montrer : ce qui a changé glisse à sa place.
    reseau.then(([p, toutes]) => {
      if (moi === sequence && !hote.querySelector('[data-voile]')) afficher(hote, id, p, toutes);
    }).catch(() => {});
    return;
  }
  chargement(hote, 'fiche');
  let p, toutes;
  try {
    // La liste sert uniquement a savoir qui vient avant et apres : sans elle,
    // les fleches ne sauraient pas ou aller.
    [p, toutes] = await reseau;
  } catch (e) {
    if (moi !== sequence) return;
    return erreur(hote, `Cette plante est introuvable (${e.message}).`, () => ecranPlante(hote, id));
  }
  if (moi === sequence) afficher(hote, id, p, toutes);
}

function afficher(hote, id, p, toutes) {
  const signature = JSON.stringify([p, toutes.map(x => x.id)]);
  if (signature === empreinte) return;
  const surPlace = empreinte !== null;
  empreinte = signature;

  const rang = toutes.findIndex(x => x.id === p.id);
  const voisine = (pas) => (rang < 0 || toutes.length < 2)
    ? null
    : toutes[(rang + pas + toutes.length) % toutes.length];
  const precedente = voisine(-1);
  const suivante = voisine(1);

  // Le fond est FIXE et le contenu roule par-dessus : la plante reste sous les
  // yeux pendant qu'on lit ses soins, au lieu de disparaitre au premier scroll.
  // Le dessin plutot que la photo : derriere un contenu qui defile, un cliche
  // de rebord de fenetre apporte surtout du desordre — cadre de fenetre, mur
  // d'en face, vaisselle. Le dessin ne montre que la plante.
  const fond = `<div class="fond__illus">${visuelPlante(p)}</div>`;

  const fleche = (cible, sens, libelle, vers) => cible
    ? `<a class="ic-bouton" href="#/plante/${cible.id}" data-vers="${vers}"
          aria-label="${libelle} : ${esc(cible.nom)}" title="${esc(cible.nom)}">
         ${icone(sens, 18)}</a>`
    : '';

  const html = `
    <div class="fond${p.portrait ? ' fond--portrait' : ''}" aria-hidden="true">${fond}<span class="fond__voile"></span></div>

    <article class="fiche fiche--superposee${p.portrait ? ' fiche--portrait' : ''}" data-glissable>
      <nav class="fiche__barre">
        <a class="ic-bouton" href="#/" aria-label="Retour">${icone('retour', 20)}</a>
        <span class="fiche__nav">
          ${fleche(precedente, 'retour', 'Plante précédente', 'precedent')}
          ${fleche(suivante, 'suivant', 'Plante suivante', 'suivant')}
        </span>
        <button type="button" class="bouton bouton--petit" data-editer>
          ${icone('crayon', 15)}<span>Modifier</span></button>
      </nav>

      ${p.archivee_le ? `<div class="bandeau-archive">
        <span>Archivée le ${dateFR(p.archivee_le.slice(0, 10), { annee: true })}</span>
        <button type="button" class="bouton bouton--petit" data-restaurer>
          <span>Remettre dans la collection</span></button>
      </div>` : ''}

      <div class="fiche__titre">
        <h1>${esc(p.nom)}</h1>
        ${sousTitre(p) ? `<p>${esc(sousTitre(p))}</p>` : ''}
      </div>

      <div class="fiche__corps">
        <p class="lieu">
          <button type="button" class="lieu__bouton" data-deplacer>
            ${esc(p.piece)}${p.emplacement ? ` · ${esc(p.emplacement)}` : ''}
            <span class="lieu__crayon">${icone('lieu', 13)}</span>
          </button>
          ${jaugeLumiere(p.lumiere_besoin)}
        </p>

        ${attributs(p)}
        <a class="bouton bouton--docteur" href="#/docteur/${p.id}">
          ${icone('observation', 17)}<span>Elle va mal ?</span></a>
        ${soins(p)}
        ${croissance(p)}
        ${entretien(p)}
        ${journal(p)}
      </div>
    </article>`;

  // Les <details> ouverts survivent au redessin : un calcul qu'on est en train
  // de lire ne se referme pas parce qu'une donnée a changé ailleurs.
  const ouverts = [...hote.querySelectorAll('details[open]')]
    .map(d => d.closest('[data-cle]')?.dataset.cle).filter(Boolean);
  if (surPlace) {
    transposer(hote, () => { hote.innerHTML = html; });
    ouverts.forEach(c => hote.querySelector(`[data-cle="${c}"] details`)?.setAttribute('open', ''));
  } else {
    hote.innerHTML = html;
    fondreImages(hote);
  }

  /* Glisser d'une plante à l'autre. Une seule position `pos`, écrite par le
     doigt comme par le ressort : on peut rattraper une fiche en plein vol. */
  const art = hote.querySelector('.fiche');
  const illus = hote.querySelector('.fond__illus');
  const cadre = hote.querySelector('.fond');
  ecran.abandon?.abort();
  ecran.abandon = new AbortController();
  const { signal } = ecran.abandon;
  let pos = 0, depart = 0, anim = null, voisines = null;
  signal.addEventListener('abort', () => anim?.arreter());
  const largeur = () => innerWidth;

  const rendrePos = v => {
    pos = v;
    art.style.transform = `translate3d(${v}px, 0, 0)`;
    art.style.opacity = 1 - Math.min(1, Math.abs(v) / largeur()) * .7;
    illus.style.transform = `translate3d(${v}px, 0, 0)`;
    if (voisines) {
      voisines.av.style.transform = `translate3d(${v - largeur()}px, 0, 0)`;
      voisines.ap.style.transform = `translate3d(${v + largeur()}px, 0, 0)`;
    }
  };

  // Les deux voisines attendent de chaque côté : le portrait suivant arrive
  // AVEC le doigt, il ne paraît pas une fois le geste fini.
  const poserVoisines = () => {
    if (voisines || !precedente) return;
    const creer = q => {
      const n = document.createElement('div');
      n.className = 'fond__illus fond__illus--voisine';
      n.innerHTML = visuelPlante(q);
      cadre.insertBefore(n, cadre.querySelector('.fond__voile'));
      return n;
    };
    voisines = { av: creer(precedente), ap: creer(suivante) };
  };

  const allerVers = (cible, vers, vitesse = 0) => {
    if (!cible) return;
    const aller = () => {
      // Parti entre-temps (retour pendant le glissement) : ne pas y ramener.
      if (location.hash !== `#/plante/${id}`) return;
      glissementFait = true;
      // Sans empiler l'historique : le retour du téléphone ramène à l'accueil,
      // pas à travers chaque plante feuilletée.
      location.replace(`#/plante/${cible.id}`);
    };
    if (reduit()) return aller();
    poserVoisines();
    anim?.arreter();
    anim = ressort({ de: pos, vers: vers === 'suivant' ? -largeur() : largeur(), vitesse,
                     ...RESSORTS.geste, precision: 1, auPas: rendrePos, aLaFin: aller });
  };

  hote.querySelectorAll('[data-vers]').forEach(a => a.addEventListener('click', ev => {
    ev.preventDefault();
    if (anim && !anim.fini) return;
    allerVers(a.dataset.vers === 'suivant' ? suivante : precedente, a.dataset.vers);
  }));

  if (precedente) {
    geste(hote.querySelector('[data-glissable]'), {
      signal,
      garde: ev => ev.target.closest('input, textarea, select, .pellicule'),
      surDebut: () => { anim?.arreter(); depart = pos; poserVoisines(); },
      surPas: d => rendrePos(depart + d),
      surFin: (d, v, annule) => {
        const vise = pos + projeter(v);
        const borne = Math.max(-3000, Math.min(3000, v));
        if (!annule && Math.abs(vise) > largeur() * .33) {
          allerVers(vise < 0 ? suivante : precedente, vise < 0 ? 'suivant' : 'precedent', borne);
        } else {
          anim = ressort({ de: pos, vers: 0, vitesse: borne, ...RESSORTS.geste, precision: .5, auPas: rendrePos,
            aLaFin: () => { art.style.transform = art.style.opacity = illus.style.transform = ''; } });
        }
      },
    });
    // Les deux prochaines sont déjà chargées quand le doigt arrive.
    [precedente, suivante].forEach(q => { if (q.portrait) new Image().src = q.portrait; });
    [precedente, suivante].forEach(q => {
      if (!memoire.recent(`plante:${q.id}`, 60000)) chargerFiche(q.id).catch(() => {});
    });
  }

  // Après une écriture : réponse fraîche, redessin sur place, le défilement ne
  // bouge pas et ce qui a changé glisse. L'accueil suit en arrière-plan.
  const recharger = async () => {
    const moi = sequence;
    const frais = await chargerFiche(id, { forcer: true });
    memoire.charger('plantes:moi', () => api.plantes(), { forcer: true })
      .then(l => { if (moi === sequence) afficher(hote, id, frais, l); }).catch(() => {});
    memoire.charger('aujourdhui', () => api.aujourdhui(), { forcer: true }).catch(() => {});
    if (moi === sequence) afficher(hote, id, frais, toutes);
  };
  const faire = (bouton, fn) => agir(bouton, fn).then(recharger).catch(() => {});

  hote.querySelectorAll('[data-fait]').forEach(b => b.addEventListener('click', () =>
    faire(b, () => api.marquerSoin(p.id, b.dataset.fait))));

  hote.querySelectorAll('[data-verif]').forEach(b => b.addEventListener('click', () =>
    faire(b, () => api.marquerSoin(p.id, 'verification'))));

  hote.querySelector('[data-restaurer]')?.addEventListener('click', ev =>
    faire(ev.currentTarget, () => api.planteRestaurer(p.id)));

  hote.querySelector('[data-editer]')?.addEventListener('click', () => {
    const { form, fermer } = montrerFeuille(hote, feuilleEdition(p));
    const msg = form.querySelector('[data-erreur]');
    const montrer = texte => { msg.textContent = texte; msg.hidden = false; };

    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      msg.hidden = true;
      const d = new FormData(form);
      const champs = {
        nom: (d.get('nom') || '').trim(), pot_matiere: d.get('pot_matiere'),
        pot_drainage: d.get('pot_drainage') === 'on',
        notes: (d.get('notes') || '').trim(), responsable: d.get('responsable'),
      };
      if (d.get('pot_diametre_cm')) champs.pot_diametre_cm = Number(d.get('pot_diametre_cm'));
      try {
        await api.planteModifier(p.id, champs);
        const fichier = form.querySelector('input[name=portrait]').files[0];
        if (fichier) await api.portraitEnvoyer(p.id, fichier);
      } catch (e) {
        // Le détail du serveur dit quoi faire (« détoure la plante sur l'iPhone… »).
        return montrer(e.detail || e.message);
      }
      fermer();
      recharger();
    });

    form.querySelector('[data-sans-portrait]')?.addEventListener('click', async () => {
      try { await api.portraitRetirer(p.id); } catch (e) { return montrer(e.detail || e.message); }
      fermer();
      recharger();
    });

    form.querySelector('[data-archiver]').addEventListener('click', async () => {
      if (!confirm(`Retirer « ${p.nom} » de ta collection ? Tu pourras la remettre depuis « Archivées ».`)) return;
      try { await api.planteArchiver(p.id); } catch (e) { return montrer(e.detail || e.message); }
      location.hash = '#/';
    });
  });

  const ouvrir = (existante) => {
    const { form, fermer } = montrerFeuille(hote, feuille(existante));
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const valeurs = lire(form);
      if (existante) {
        await api.journalModifier(p.id, existante.id, valeurs);
      } else {
        const creee = await api.journalAjouter(p.id, valeurs);
        const fichier = form.querySelector('input[name=photo]')?.files?.[0];
        if (fichier && creee?.id) await api.journalPhoto(p.id, creee.id, fichier);
      }
      fermer();
      recharger();
    });
    // Sur téléphone, ouvrir la roue des dates d'office cacherait tout le formulaire.
    if (matchMedia('(hover: hover)').matches) form.querySelector('input[name=date]').focus();
  };

  hote.querySelector('[data-deplacer]')?.addEventListener('click', async () => {
    const lieux = await api.emplacements();
    const { form, fermer } = montrerFeuille(hote, feuilleLieu(p, lieux));

    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const d = new FormData(form);
      let cle = d.get('emplacement');
      const nom = (d.get('n_nom') || '').trim();
      const piece = (d.get('n_piece') || '').trim();
      // Un nouvel emplacement rempli l'emporte sur la case cochee : c'est ce
      // qu'on vient d'ecrire, donc c'est ce qu'on veut.
      if (nom && piece) {
        const cree = await api.emplacementCreer({
          nom, piece, orientation: d.get('n_orientation') || null,
          distance_m: d.get('n_distance') ? Number(d.get('n_distance')) : null,
          voilage: d.get('n_voilage') === 'on',
        });
        cle = cree.cle;
      } else if (nom || piece) {
        alert('Un nouvel emplacement a besoin d’une pièce ET d’un nom.');
        return;
      }
      if (!cle) { alert('Choisis un emplacement, ou décris-en un nouveau.'); return; }
      await api.deplacer(p.id, cle);
      fermer();
      recharger();
    });
  });

  hote.querySelector('[data-ajouter]')?.addEventListener('click', () => ouvrir(null));

  hote.querySelectorAll('[data-modifier]').forEach(b => b.addEventListener('click', () =>
    ouvrir(p.journal.find(e => e.id === Number(b.dataset.modifier)))));

  hote.querySelectorAll('[data-supprimer]').forEach(b => b.addEventListener('click', async () => {
    const e = p.journal.find(x => x.id === Number(b.dataset.supprimer));
    if (!confirm(`Supprimer « ${e.type_label} · ${dateFR(e.date)} » ?`)) return;
    try { await api.journalSupprimer(p.id, e.id); }
    catch { return signaler('Pas supprimée : le serveur n’a pas répondu.'); }
    recharger();
  }));
}
