/* Ajouter une plante : photographier, relire ce que l'IA propose, ranger. */

import * as api from '../lib/api.js';
import { illustration } from '../lib/illus.js';
import { esc, icone, jourCourant, erreur, sansIA, etape, pendant, Abandon } from '../lib/ui.js';

const MATIERES = [
  ['plastique', 'Plastique'], ['terre_cuite', 'Terre cuite'],
  ['ceramique', 'Céramique'], ['metal', 'Métal'], ['suspendu', 'Suspendu'],
];

const ORIENTATIONS = ['sud', 'sud-ouest', 'sud-est', 'ouest', 'est',
                      'nord-ouest', 'nord-est', 'nord'];

/* ---------- étape 1 : les photos ---------- */

function ecranPhotos() {
  return `
    <header class="entete">
      <a class="lien-retour" href="#/">${icone('retour', 16)} Mes plantes</a>
      <h1 class="entete__titre">Nouvelle plante</h1>
    </header>

    <form class="bloc" data-photos>
      <p class="prose">Photographie la plante en entier, puis une feuille de
        près si tu peux. Deux ou trois photos suffisent — c'est la forme des
        feuilles qui permet de l'identifier.</p>

      <label class="depose">
        <input type="file" name="photos" accept="image/*" multiple required>
        <span class="depose__ic">${icone('plus', 22)}</span>
        <span class="depose__texte">Choisir ou photographier</span>
      </label>

      <div class="apercus" data-apercus></div>

      <label class="champ"><span>Un indice <i>facultatif</i></span>
        <input name="indice" placeholder="achetée comme « calathea »"
               autocomplete="off">
      </label>

      <button class="bouton bouton--plein" type="submit" disabled data-envoyer>
        Identifier</button>
      <p class="aide">Cela prend trente à quarante secondes.</p>
    </form>`;
}

/* ---------- étape 2 : la relecture ---------- */

function champNombre(nom, libelle, valeur, unite = '', pas = 1) {
  return `<label><span>${libelle}${unite ? ` (${unite})` : ''}</span>
    <input type="number" name="${nom}" value="${valeur ?? ''}" step="${pas}"
      min="0" inputmode="decimal"></label>`;
}

function ecranRelecture(res, lieux) {
  const f = res.fiche;
  const a = f.arrosage || {};
  const sur = Math.round((f.confiance || 0) * 100);
  return `
    <header class="entete">
      <button class="lien-retour" type="button" data-recommencer>
        ${icone('retour', 16)} Reprendre les photos</button>
      <h1 class="entete__titre">${esc(f.nom_fr || 'Plante')}</h1>
      <p class="entete__date">${esc(f.nom_latin || '')} · identifiée à ${sur} %</p>
    </header>

    ${res.deja_connue ? `
      <div class="bloc bloc--note">
        <p><b>Tu as déjà une fiche pour cette espèce</b> (${esc(res.cle_connue)}).
        Elle sera réutilisée telle quelle : une fiche relue vaut mieux qu'une
        seconde, générée.</p>
      </div>` : ''}

    ${(f.alternatives || []).length ? `
      <p class="aide">Autres hypothèses : ${esc(f.alternatives.join(', '))}.
        Si l'identification est fausse, reprends les photos.</p>` : ''}

    <form data-fiche>
      <div class="bloc">
        <div class="bloc__tete"><h2 class="bloc__titre">Elle s'appellera</h2></div>
        <label class="champ">
          <input name="nom" value="${esc(f.nom_fr || '')}" required
                 autocomplete="off">
        </label>
        <div class="apercu-dessin">${illustration(f.dessin_proche, f.dessin_proche, f.dessin_parametres)}</div>
        <p class="aide">${f.dessin_parametres
          ? "Dessin généré d'après tes photos."
          : "Silhouette choisie par l'IA parmi les dessins existants."}</p>
      </div>

      <div class="bloc">
        <div class="bloc__tete"><h2 class="bloc__titre">Son pot</h2></div>
        <div class="duo">
          ${champNombre('pot_diametre_cm', 'Diamètre', f.pot_diametre_cm, 'cm', 0.5)}
          <label><span>Matière</span>
            <select name="pot_matiere">
              ${MATIERES.map(([v, l]) => `<option value="${v}"
                ${f.pot_matiere === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select></label>
        </div>
        <p class="aide">Le diamètre et la matière corrigent l'intervalle
          d'arrosage — la terre cuite sèche plus vite, un gros pot plus lentement.</p>
      </div>

      <div class="bloc">
        <div class="bloc__tete"><h2 class="bloc__titre">Où elle va</h2></div>
        <div class="lieux">
          ${lieux.map((l, i) => `<label class="lieux__choix">
            <input type="radio" name="emplacement" value="${esc(l.cle)}"
              ${i === 0 ? 'checked' : ''}>
            <span class="lieux__nom">${esc(l.piece)} · ${esc(l.nom)}</span>
            <span class="lieux__lum">${esc(l.lumiere_label)}</span>
          </label>`).join('')}
        </div>
        <details class="champ" ${lieux.length ? '' : 'open'}>
          <summary>Nouvel emplacement</summary>
          <div class="duo">
            <label><span>Pièce</span><input name="n_piece" autocomplete="off"></label>
            <label><span>Nom de l’endroit</span><input name="n_nom" autocomplete="off"></label>
          </div>
          <div class="duo">
            <label><span>Fenêtre la plus proche</span>
              <select name="n_orientation"><option value="">—</option>
                ${ORIENTATIONS.map(o => `<option value="${o}">${o}</option>`).join('')}
              </select></label>
            ${champNombre('n_distance', 'Distance', '', 'm', 0.5)}
          </div>
        </details>
      </div>

      <div class="bloc">
        <div class="bloc__tete"><h2 class="bloc__titre">Premier arrosage</h2></div>
        <label class="champ">
          <input type="date" name="dernier_arrosage" value="${jourCourant()}"
                 max="${jourCourant()}">
        </label>
        <p class="aide">Quand l'as-tu arrosée pour la dernière fois ? Sans cette
          date elle serait due dès aujourd'hui.</p>
      </div>

      <div class="bloc">
        <div class="bloc__tete"><h2 class="bloc__titre">Ce que l'IA propose</h2></div>
        <div class="duo">
          ${champNombre('base_jours', 'Arrosage de référence', a.base_jours, 'j')}
          ${champNombre('hiver_facteur', 'Facteur d’hiver', a.hiver_facteur, '', 0.1)}
        </div>
        <p class="prose">${esc(a.comment || '')}</p>
        <p class="prose">${esc(f.lumiere_texte || '')}</p>
        <p class="aide">Ces chiffres valent pour un pot plastique de 18 cm en
          lumière moyenne ; le calcul les adapte ensuite à ton pot et à ton coin.
          Corrige-les si tu sais mieux.</p>
      </div>

      <button class="bouton bouton--plein" type="submit">Ajouter à mes plantes</button>
    </form>`;
}

/* ---------- écran ---------- */

export default async function ecranAjouter(hote) {
  const etat = await api.iaEtat().catch(() => ({ disponible: false }));
  if (!etat.disponible) {
    return sansIA(hote, 'L’ajout par photo', '#/');
  }

  let fichiers = [];
  hote.innerHTML = ecranPhotos();

  const form = hote.querySelector('[data-photos]');
  const champ = form.querySelector('input[name=photos]');
  const bouton = form.querySelector('[data-envoyer]');
  const apercus = form.querySelector('[data-apercus]');

  champ.addEventListener('change', () => {
    fichiers = [...champ.files].slice(0, 3);
    bouton.disabled = fichiers.length === 0;
    // L'aperçu vient du fichier local : rien ne part sur le réseau tant
    // qu'on n'a pas appuyé sur « Identifier ».
    apercus.innerHTML = fichiers.map(f =>
      `<img class="apercu" width="76" height="76" decoding="async" src="${URL.createObjectURL(f)}" alt="">`).join('');
  });

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const indice = form.querySelector('input[name=indice]').value.trim();

    let res;
    try {
      // Le formulaire reste en place SOUS le voile : annuler le fait
      // réapparaître avec ses photos, sans avoir à tout recommencer.
      res = await pendant('Identification en cours',
        `L'IA regarde ${fichiers.length > 1 ? `tes ${fichiers.length} photos`
          : 'ta photo'}, rédige la fiche et dessine la plante si l'espèce est `
        + 'nouvelle. Trente à quarante secondes.',
        () => api.identifier(fichiers, indice));
    } catch (e) {
      if (e instanceof Abandon) return;
      return erreur(hote, `L'identification a échoué (${e.message}).`,
        () => ecranAjouter(hote));
    }

    const lieux = res.emplacements || [];
    etape(hote, ecranRelecture(res, lieux));
    hote.querySelector('[data-recommencer]')
      .addEventListener('click', () => ecranAjouter(hote));

    hote.querySelector('[data-fiche]').addEventListener('submit', async ev2 => {
      ev2.preventDefault();
      const d = new FormData(ev2.target);
      const envoi = ev2.target.querySelector('button[type=submit]');
      envoi.disabled = true;
      envoi.textContent = 'Enregistrement…';

      try {
        let emplacement = d.get('emplacement');
        const nPiece = (d.get('n_piece') || '').trim();
        const nNom = (d.get('n_nom') || '').trim();
        if (nPiece && nNom) {
          const cree = await api.emplacementCreer({
            nom: nNom, piece: nPiece,
            orientation: d.get('n_orientation') || null,
            distance_m: d.get('n_distance') ? Number(d.get('n_distance')) : null,
          });
          emplacement = cree.cle;
        }

        // La fiche part telle qu'elle a été relue, pas telle qu'elle est
        // arrivée : les deux chiffres modifiables sont réinjectés dedans.
        const fiche = structuredClone(res.deja_connue ? res.fiche_connue : res.fiche);
        fiche.cle = res.deja_connue ? res.cle_connue : res.fiche.cle;
        if (!res.deja_connue) {
          fiche.arrosage.base_jours = Number(d.get('base_jours'));
          fiche.arrosage.hiver_facteur = Number(d.get('hiver_facteur'));
        }

        const cree = await api.planteCreer({
          fiche, espece: fiche.cle, nom: d.get('nom').trim(), emplacement,
          pot_diametre_cm: d.get('pot_diametre_cm') ? Number(d.get('pot_diametre_cm')) : null,
          pot_matiere: d.get('pot_matiere'),
          dernier_arrosage: d.get('dernier_arrosage') || null,
        });
        location.hash = `#/plante/${cree.id}`;
      } catch (e) {
        envoi.disabled = false;
        envoi.textContent = 'Ajouter à mes plantes';
        alert(`Enregistrement impossible : ${e.message}`);
      }
    });
  });
}
