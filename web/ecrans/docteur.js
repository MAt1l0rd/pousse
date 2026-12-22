/* Docteur plante : décrire le problème, répondre à des questions, lire un
   diagnostic. En deux temps, parce qu'un diagnostic rendu directement sur une
   photo et trois mots serait une devinette présentée avec aplomb. */

import * as api from '../lib/api.js';
import { esc, icone, jourCourant, chargement, erreur, sansIA, etape, pendant, Abandon } from '../lib/ui.js';

const GRAVITE = {
  'benin': ['Bénin', 'grave--benin'],
  'a-traiter': ['À traiter', 'grave--traiter'],
  'urgent': ['Urgent', 'grave--urgent'],
};

const QUAND = {
  maintenant: 'Tout de suite',
  'cette-semaine': 'Cette semaine',
  ensuite: 'Ensuite',
};

function entete(nom, retour) {
  return `<header class="entete">
    <a class="lien-retour" href="${retour}">${icone('retour', 16)} ${esc(nom)}</a>
    <h1 class="entete__titre">Elle va mal ?</h1>
  </header>`;
}

/* ---------- étape 1 ---------- */

function etapeDecrire(nom, retour) {
  return `${entete(nom, retour)}
    <form class="bloc" data-decrire>
      <p class="prose">Photographie ce qui ne va pas — une feuille abîmée de
        près en dit plus que la plante entière. Décris ensuite ce que tu
        observes, avec tes mots.</p>

      <label class="depose">
        <input type="file" name="photos" accept="image/*" multiple required>
        <span class="depose__ic">${icone('plus', 22)}</span>
        <span class="depose__texte">Choisir ou photographier</span>
      </label>
      <div class="apercus" data-apercus></div>

      <label class="champ"><span>Ce que tu remarques</span>
        <textarea name="description" rows="3" required
          placeholder="Les bords des feuilles brunissent depuis une semaine…"></textarea>
      </label>

      <button class="bouton bouton--plein" type="submit" disabled data-envoyer>
        Demander</button>
      <p class="aide">Deux échanges d'une vingtaine de secondes chacun.</p>
    </form>`;
}

/* ---------- étape 2 : les questions ---------- */

function etapeQuestions(nom, retour, res) {
  return `${entete(nom, retour)}
    <div class="bloc">
      <div class="bloc__tete"><h2 class="bloc__titre">Ce que je vois</h2></div>
      <p class="prose">${esc(res.constat)}</p>
    </div>

    <form data-reponses>
      ${res.questions.map((q, i) => `
        <div class="bloc">
          <p class="question">${esc(q.texte)}</p>
          <div class="chips" role="radiogroup" aria-label="${esc(q.texte)}">
            ${q.choix.map((c, j) => `<label class="chip">
              <input type="radio" name="q${i}" value="${esc(c)}"
                     ${j === 0 ? 'required' : ''}><span>${esc(c)}</span></label>`).join('')}
          </div>
          <p class="aide">${esc(q.pourquoi)}</p>
        </div>`).join('')}

      <button class="bouton bouton--plein" type="submit">Obtenir le diagnostic</button>
    </form>`;
}

/* ---------- étape 3 : le diagnostic ---------- */

function etapeDiagnostic(nom, retour, d) {
  const [libelle, classe] = GRAVITE[d.gravite] || ['—', ''];
  const sur = Math.round((d.confiance || 0) * 100);
  return `${entete(nom, retour)}
    <div class="bloc bloc--diagnostic ${classe}">
      <span class="gravite">${esc(libelle)}</span>
      <h2 class="diagnostic__titre">${esc(d.diagnostic)}</h2>
      <p class="prose">${esc(d.explication)}</p>
      <p class="aide">Certitude estimée : ${sur} %. ${sur < 70
        ? 'Faible — traite le plus probable, mais garde les autres pistes en tête.'
        : ''}</p>
    </div>

    <div class="bloc">
      <div class="bloc__tete"><h2 class="bloc__titre">Quoi faire</h2></div>
      <ol class="traitement">
        ${d.traitement.map(t => `<li>
          <span class="traitement__quand">${esc(QUAND[t.quand] || t.quand)}</span>
          <span>${esc(t.action)}</span></li>`).join('')}
      </ol>
    </div>

    <div class="bloc">
      <div class="bloc__tete"><h2 class="bloc__titre">Comment savoir si ça marche</h2></div>
      <p class="prose">${esc(d.a_surveiller)}</p>
      ${(d.autres_pistes || []).length ? `<p class="aide">Pistes non écartées :
        ${esc(d.autres_pistes.join(' · '))}</p>` : ''}
    </div>

    <button class="bouton bouton--plein" data-journal>
      ${icone('plus', 18)}<span>Garder dans le journal</span></button>
    <a class="bouton" href="${retour}" style="margin-top:8px">Revenir à la plante</a>`;
}

/* ---------- écran ---------- */

export default async function ecranDocteur(hote, id) {
  chargement(hote);
  const retour = `#/plante/${id}`;
  let plante;
  try {
    plante = await api.plante(id);
  } catch (e) {
    return erreur(hote, `Plante introuvable (${e.message}).`, () => { location.hash = '#/'; });
  }

  const etat = await api.iaEtat().catch(() => ({ disponible: false }));
  if (!etat.disponible) {
    return sansIA(hote, 'Le docteur', retour);
  }

  let fichiers = [];
  let description = '';

  const decrire = () => {
    etape(hote, etapeDecrire(plante.nom, retour));
    const form = hote.querySelector('[data-decrire]');
    const champ = form.querySelector('input[name=photos]');
    const bouton = form.querySelector('[data-envoyer]');
    const apercus = form.querySelector('[data-apercus]');

    champ.addEventListener('change', () => {
      fichiers = [...champ.files].slice(0, 3);
      bouton.disabled = fichiers.length === 0;
      apercus.innerHTML = fichiers.map(f =>
        `<img class="apercu" width="76" height="76" decoding="async" src="${URL.createObjectURL(f)}" alt="">`).join('');
    });

    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      description = form.querySelector('textarea').value.trim();
      let res;
      try {
        res = await pendant('Examen en cours',
          "L'IA regarde la photo et prépare ses questions.",
          () => api.docteurQuestions(fichiers, description, id));
      } catch (e) {
        if (e instanceof Abandon) return;
        return erreur(hote, `L'examen a échoué (${e.message}).`, decrire);
      }
      questions(res);
    });
  };

  const questions = (res) => {
    etape(hote, etapeQuestions(plante.nom, retour, res));
    hote.querySelector('[data-reponses]').addEventListener('submit', async ev => {
      ev.preventDefault();
      const d = new FormData(ev.target);
      const reponses = res.questions.map((q, i) => ({
        question: q.texte, reponse: d.get(`q${i}`) || 'sans réponse',
      }));
      let diag;
      try {
        diag = await pendant('Diagnostic en cours',
          'Les réponses sont recoupées avec ce que montre la photo.',
          () => api.docteurDiagnostic(fichiers, description, reponses, id));
      } catch (e) {
        if (e instanceof Abandon) return;
        return erreur(hote, `Le diagnostic a échoué (${e.message}).`, () => questions(res));
      }
      diagnostic(diag);
    });
  };

  const diagnostic = (d) => {
    etape(hote, etapeDiagnostic(plante.nom, retour, d));
    const bouton = hote.querySelector('[data-journal]');
    bouton.addEventListener('click', async () => {
      bouton.disabled = true;
      // Le diagnostic devient une entrée du journal : dans six mois, c'est
      // la seule trace de ce qui s'est passé et de ce qu'on a tenté.
      const note = `${d.diagnostic}. ${d.traitement.map(t => t.action).join(' ')}`;
      try {
        await api.journalAjouter(Number(id), {
          type: 'observation', date: jourCourant(),
          note: note.slice(0, 900), symptomes: [], mesures: null,
        });
        bouton.textContent = 'Gardé dans le journal';
      } catch (e) {
        bouton.disabled = false;
        alert(`Impossible d'enregistrer : ${e.message}`);
      }
    });
  };

  decrire();
}
