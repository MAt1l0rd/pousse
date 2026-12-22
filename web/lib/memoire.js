/* Ce que l'app sait déjà : on affiche d'abord, on vérifie ensuite.
 *
 * L'app passe souvent en HTTP simple : pas de contexte sécurisé, donc pas
 * de service worker. localStorage fait le travail qui compte, et rien n'est
 * perdu s'il est vide : on retombe sur le réseau.
 */

import { MOCK } from './api.js';

// À incrémenter si la forme des données change : l'ancien cache est ignoré.
const PREFIXE = 'pousse.m1.';

const vives = new Map();          // cle -> { valeur, le }
const enVol = new Map();          // cle -> { promesse, generation }
const generations = new Map();

export function lire(cle) {
  if (vives.has(cle)) return vives.get(cle).valeur;
  if (MOCK) return undefined;
  try {
    const brut = localStorage.getItem(PREFIXE + cle);
    if (brut == null) return undefined;
    const valeur = JSON.parse(brut);
    vives.set(cle, { valeur, le: 0 });
    return valeur;
  } catch { return undefined; }
}

function ecrire(cle, valeur) {
  vives.set(cle, { valeur, le: Date.now() });
  if (MOCK) return;
  try { localStorage.setItem(PREFIXE + cle, JSON.stringify(valeur)); } catch { /* plein ou privé */ }
}

// Une seule requête par clé en vol : trois écrans qui demandent la même liste
// reçoivent la même réponse.
export function charger(cle, faire, { forcer = false } = {}) {
  const vol = enVol.get(cle);
  if (vol && !forcer) return vol.promesse;
  const generation = (generations.get(cle) || 0) + 1;
  generations.set(cle, generation);
  const promesse = faire().then(valeur => {
    // Une réponse partie AVANT une écriture ne doit pas écraser celle d'après.
    if (generations.get(cle) === generation) ecrire(cle, valeur);
    return valeur;
  }).finally(() => { if (enVol.get(cle)?.generation === generation) enVol.delete(cle); });
  enVol.set(cle, { promesse, generation });
  return promesse;
}

export const recent = (cle, ms) => (Date.now() - (vives.get(cle)?.le ?? 0)) < ms;

export function oublier(cle) {
  vives.delete(cle);
  try { localStorage.removeItem(PREFIXE + cle); } catch { /* privé */ }
}
