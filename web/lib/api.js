/* Le SEUL endroit qui sait si les données viennent du mock ou du serveur.
 *
 * Les écrans appellent ces fonctions sans jamais savoir laquelle des deux
 * sources répond : le jour où le backend livre le journal, il n'y a rien à
 * nettoyer ailleurs, et aucune branche `if (MOCK)` ne traîne dans l'interface.
 */

import { jourCourant } from './ui.js';

export const MOCK = new URLSearchParams(location.search).has('mock')
  || ['8085', '8086'].includes(location.port)
  || location.protocol === 'file:';

export const PIECES_ORDRE = ['Salon', 'Cuisine', 'Chambre', 'Bureau', 'Salle de bain'];

// 43 Ko de données factices : chargés seulement quand on les demande.
const { JOUR, SAISON, PLANTES } = MOCK
  ? await import('./mock.js')
  : { JOUR: null, SAISON: null, PLANTES: [] };

/* ---------- état factice, mutable ---------- */

const faux = structuredClone(PLANTES);
let prochainId = 9000;

const parId = id => faux.find(p => p.id === Number(id));

function decale(soin, date) {
  soin.dernier_le = date;
  const d = new Date(Date.parse(date + 'T00:00:00') + soin.intervalle_jours * 864e5);
  soin.due_le = d.toISOString().slice(0, 10);
  const reste = Math.round((d - Date.parse(JOUR + 'T00:00:00')) / 864e5);
  soin.dans_jours = Math.max(0, reste);
  soin.retard_jours = Math.max(0, -reste);
  soin.du = reste <= 0;
}

function itemsDus() {
  const items = [];
  for (const p of faux) {
    for (const s of p.soins) {
      if (!s.du) continue;
      items.push({
        id: `${p.id}:${s.type}`, plante_id: p.id, plante: p.nom, cle: p.cle,
        photo: p.photo, espece: p.espece, piece: p.piece,
        type: s.type, type_label: s.type_label, due_le: s.due_le,
        retard_jours: s.retard_jours, comment: s.comment,
      });
    }
  }
  // Le plus en retard d'abord : c'est l'ordre dans lequel on veut agir.
  items.sort((a, b) => b.retard_jours - a.retard_jours || a.plante.localeCompare(b.plante));
  return items;
}

async function http(chemin, options) {
  const r = await fetch(chemin, options);
  if (!r.ok) {
    // Le serveur explique ses 400 (« pas de transparence : … ») : on garde ce
    // texte pour l'afficher tel quel plutôt qu'un « 400 sur /api/… » muet.
    const e = new Error(`${r.status} sur ${chemin}`);
    try { e.detail = (await r.json()).detail; } catch { /* corps non JSON */ }
    throw e;
  }
  return r.status === 204 ? null : r.json();
}

const json = corps => ({
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(corps),
});

/* ---------- lecture ---------- */

export async function aujourdhui() {
  if (!MOCK) return http('/api/today');
  return { date: JOUR, saison: SAISON, items: itemsDus() };
}

// `vue` : moi (défaut), colocs, archivees. Le mock n'a que « moi ».
export async function plantes(vue = 'moi') {
  if (!MOCK) return http(vue === 'moi' ? '/api/plantes' : `/api/plantes?vue=${vue}`);
  if (vue !== 'moi') return [];
  return faux.map(p => {
    const prochain = p.soins.slice().sort((a, b) => a.due_le.localeCompare(b.due_le))[0];
    return {
      id: p.id, cle: p.cle, nom: p.nom, espece: p.espece, photo: p.photo, portrait: p.portrait || null, portrait_carte: p.portrait_carte || p.portrait || null,
      piece: p.piece, emplacement: p.emplacement, lumiere_badge: p.lumiere_badge,
      prochain: prochain && {
        type: prochain.type, type_label: prochain.type_label, due_le: prochain.due_le,
        dans_jours: prochain.dans_jours, retard_jours: prochain.retard_jours,
        du: prochain.du,
      },
    };
  });
}

export async function plante(id) {
  if (!MOCK) return http(`/api/plantes/${id}`);
  const p = parId(id);
  if (!p) throw new Error('plante inconnue');
  return structuredClone(p);
}

/* ---------- écriture ---------- */

export async function marquerSoin(planteId, type, date = null) {
  // ⚠️ Le defaut ne peut PAS etre `JOUR` : c'est la date figee du mock
  // ('2026-08-31'), et un appel sans date explicite (le bouton "Fait" de la
  // fiche, ou `toutFait()` par piece) l'envoyait telle quelle a l'API reelle
  // — un soin marque "aujourd'hui" s'enregistrait avec la date du mock.
  if (!MOCK) return http('/api/soin', json({ plante_id: planteId, type, date: date || jourCourant() }));
  date = date || JOUR;
  const p = parId(planteId);
  const s = p.soins.find(x => x.type === type);
  if (s) decale(s, date);
  p.journal.unshift({
    id: prochainId++, type, type_label: s ? s.type_label : type,
    date, note: null, symptomes: [], mesures: null, photos: [],
  });
  return { ok: true };
}

// `piece` absent = tout ce qui est dû, toutes pièces confondues.
export async function toutFait(piece = null) {
  // Jamais d'arrosage ici : « tout fait » sur une pièce suggérerait de tout
  // arroser, alors que la plante est peut-être simplement encore humide.
  const cibles = itemsDus().filter(i => i.type !== 'arrosage' && (!piece || i.piece === piece));
  if (!MOCK) {
    if (!piece) return http('/api/soins/tout-fait', { method: 'POST' });
    for (const i of cibles) await marquerSoin(i.plante_id, i.type);
    return { ok: true, faits: cibles.length };
  }
  for (const i of cibles) await marquerSoin(i.plante_id, i.type);
  return { ok: true, faits: cibles.length };
}

export async function journalAjouter(planteId, entree) {
  if (!MOCK) return http('/api/journal', json({ plante_id: planteId, ...entree }));
  const p = parId(planteId);
  const s = p.soins.find(x => x.type === entree.type);
  // Une entrée datée d'un soin réel déplace l'échéance : le journal EST la source.
  if (s && entree.date >= (s.dernier_le || '')) decale(s, entree.date);
  const nouvelle = {
    id: prochainId++, type: entree.type,
    type_label: s ? s.type_label : (entree.type === 'observation' ? 'Observation' : entree.type),
    date: entree.date, note: entree.note || null,
    symptomes: entree.symptomes || [], mesures: entree.mesures || null, photos: [],
  };
  p.journal.push(nouvelle);
  p.journal.sort((a, b) => b.date.localeCompare(a.date));
  return nouvelle;
}

// Envoi d'une photo. En mock, l'aperçu vient du fichier local : le parcours
// se démontre en entier sans backend, et rien ne part sur le réseau.
export async function journalPhoto(planteId, entreeId, fichier) {
  if (!MOCK) {
    const corps = new FormData();
    corps.append('photo', fichier);
    return http(`/api/journal/${entreeId}/photo`, { method: 'POST', body: corps });
  }
  const p = parId(planteId);
  const e = p.journal.find(x => x.id === entreeId);
  if (e) e.photos = [...(e.photos || []), URL.createObjectURL(fichier)];
  return { ok: true };
}

export async function journalModifier(planteId, entreeId, champs) {
  if (!MOCK) return http(`/api/journal/${entreeId}`, { ...json(champs), method: 'PATCH' });
  const p = parId(planteId);
  const e = p.journal.find(x => x.id === entreeId);
  Object.assign(e, champs);
  p.journal.sort((a, b) => b.date.localeCompare(a.date));
  return e;
}

export async function journalSupprimer(planteId, entreeId) {
  if (!MOCK) return http(`/api/journal/${entreeId}`, { method: 'DELETE' });
  const p = parId(planteId);
  p.journal = p.journal.filter(x => x.id !== entreeId);
  return { ok: true };
}

/* ---------- modifier, archiver, portrait ---------- */

export async function planteModifier(planteId, champs) {
  if (!MOCK) return http(`/api/plantes/${planteId}`, { ...json(champs), method: 'PATCH' });
  Object.assign(parId(planteId), champs.nom ? { nom: champs.nom } : {});
  return { ok: true };
}

export async function planteArchiver(planteId) {
  if (!MOCK) return http(`/api/plantes/${planteId}`, { method: 'DELETE' });
  return { ok: true };
}

export async function planteRestaurer(planteId) {
  if (!MOCK) return http(`/api/plantes/${planteId}/restaurer`, { method: 'POST' });
  return { ok: true };
}

export async function portraitEnvoyer(planteId, fichier) {
  if (!MOCK) {
    const corps = new FormData();
    corps.append('photo', fichier);
    return http(`/api/plantes/${planteId}/portrait`, { method: 'POST', body: corps });
  }
  const portrait = URL.createObjectURL(fichier);
  Object.assign(parId(planteId), { portrait, portrait_carte: portrait });
  return { ok: true, portrait };
}

export async function portraitRetirer(planteId) {
  if (!MOCK) return http(`/api/plantes/${planteId}/portrait`, { method: 'DELETE' });
  Object.assign(parId(planteId), { portrait: null, portrait_carte: null });
  return { ok: true };
}

/* ---------- emplacements ---------- */

// En mock, une petite liste locale suffit a demontrer le parcours.
const fauxLieux = [
  { cle: 'salon-rebord', nom: 'Rebord de fenetre', piece: 'Salon',
    lumiere: 'forte', lumiere_label: 'Forte (soleil direct)', nb_plantes: 3 },
  { cle: 'salon-table', nom: 'Table basse', piece: 'Salon',
    lumiere: 'moyenne', lumiere_label: 'Moyenne', nb_plantes: 1 },
];

export async function emplacements() {
  if (!MOCK) return http('/api/emplacements');
  return structuredClone(fauxLieux);
}

export async function emplacementCreer(champs) {
  if (!MOCK) return http('/api/emplacements', json(champs));
  const cree = { cle: `x-${prochainId++}`, lumiere: 'moyenne',
                 lumiere_label: 'Moyenne', nb_plantes: 0, ...champs };
  fauxLieux.push(cree);
  return cree;
}

export async function deplacer(planteId, cle) {
  if (!MOCK) {
    return http(`/api/plantes/${planteId}/emplacement`,
                { ...json({ emplacement: cle }), method: 'PUT' });
  }
  const p = parId(planteId);
  const lieu = fauxLieux.find(l => l.cle === cle);
  if (lieu) { p.piece = lieu.piece; p.emplacement = lieu.nom;
              p.emplacement_lumiere = lieu.lumiere_label; }
  return { ok: true };
}

/* ---------- ajouter une plante (IA) ---------- */

export async function iaEtat() {
  if (!MOCK) return http('/api/ia/etat');
  return { disponible: false, modele: 'mock' };
}

// Multipart : la photo part telle quelle, sans passer par une chaine base64
// qui triplerait son poids sur un lien lent.
export async function identifier(fichiers, indice) {
  const corps = new FormData();
  for (const f of fichiers) corps.append('photos', f);
  if (indice) corps.append('indice', indice);
  // Le modèle met une vingtaine de secondes : le timeout de 8 s des autres
  // appels couperait systematiquement.
  const r = await fetch('/api/identifier', {
    method: 'POST', body: corps, signal: AbortSignal.timeout(120000),
  });
  if (!r.ok) throw new Error(`${r.status} sur /api/identifier`);
  return r.json();
}

export async function planteCreer(champs) {
  return http('/api/plantes', json(champs));
}

/* ---------- docteur plante ---------- */

// Les photos repartent au second appel : le diagnostic a besoin de les voir
// en meme temps que les reponses. Les garder cote serveur entre les deux
// demanderait une session, pour economiser un envoi sur un lien local.
async function docteurEnvoi(chemin, fichiers, corpsExtra) {
  const corps = new FormData();
  for (const f of fichiers) corps.append('photos', f);
  for (const [k, v] of Object.entries(corpsExtra)) corps.append(k, v);
  const r = await fetch(chemin, {
    method: 'POST', body: corps, signal: AbortSignal.timeout(120000),
  });
  if (!r.ok) throw new Error(`${r.status} sur ${chemin}`);
  return r.json();
}

export async function docteurQuestions(fichiers, description, planteId) {
  return docteurEnvoi('/api/docteur/questions', fichiers,
    { description, plante_id: String(planteId) });
}

export async function docteurDiagnostic(fichiers, description, reponses, planteId) {
  return docteurEnvoi('/api/docteur/diagnostic', fichiers,
    { description, plante_id: String(planteId), reponses: JSON.stringify(reponses) });
}
