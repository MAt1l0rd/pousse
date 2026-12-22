/* Illustrations des plantes — dessinées, pas photographiées.
 *
 * Onze photos prises par onze personnes ne font jamais une grille cohérente ;
 * onze dessins bâtis sur les mêmes primitives, si.
 *
 * Le volume vient de trois choses, et de rien d'autre : un dégradé sur chaque
 * surface, une lumière posée en haut à gauche, une ombre au sol. Les couleurs
 * viennent des jetons CSS, donc l'illustration suit le thème.
 *
 * Repère commun : viewBox 0 0 160 210, sol vers y=200.
 */

const NS = 'http://www.w3.org/2000/svg';

/* ---------- dégradés et filtres, posés une fois pour toute la page ---------- */

const lin = (id, a, b, x2 = 1, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">
     <stop offset="0" style="stop-color:${a}"/><stop offset="1" style="stop-color:${b}"/>
   </linearGradient>`;

const rad = (id, a, b, fx = '32%', fy = '28%') =>
  `<radialGradient id="${id}" cx="50%" cy="50%" r="72%" fx="${fx}" fy="${fy}">
     <stop offset="0" style="stop-color:${a}"/><stop offset="1" style="stop-color:${b}"/>
   </radialGradient>`;

const DEFS = `
  ${lin('g-feuille', 'var(--i-feuille-clair)', 'var(--i-feuille)')}
  ${lin('g-feuille-b', 'var(--i-feuille)', 'var(--i-feuille-sombre)')}
  ${lin('g-feuille-c', 'var(--i-feuille-sombre)', 'var(--i-ombre-vert)')}
  ${lin('g-fittonia', 'var(--i-fittonia-clair)', 'var(--i-fittonia-sombre)')}
  ${lin('g-fittonia-b', 'var(--i-fittonia-sombre)', 'var(--i-ombre-vert)')}
  ${lin('g-bleutee', 'var(--i-bleu-clair)', 'var(--i-bleu-sombre)')}
  ${lin('g-argentee', 'var(--i-argent-clair)', 'var(--i-argent-sombre)')}
  ${lin('g-pourpre', 'var(--i-pourpre-clair)', 'var(--i-pourpre-sombre)')}
  ${lin('g-lime', 'var(--i-lime-clair)', 'var(--i-lime-sombre)')}
  ${lin('g-panachee-blanche', 'var(--i-panache-clair)', 'var(--i-panache-sombre)')}
  ${lin('g-bronze', 'var(--i-bronze-clair)', 'var(--i-bronze-sombre)')}
  ${lin('g-rose-feuille', 'var(--i-rose-clair)', 'var(--i-rose-sombre)')}
  ${lin('g-sanse', 'var(--i-sanse-clair)', 'var(--i-sanse-sombre)')}
  ${lin('g-fronde', 'var(--i-fronde-clair)', 'var(--i-fronde-sombre)')}
  ${rad('g-pad', 'var(--i-cactus-clair)', 'var(--i-cactus-sombre)')}
  ${rad('g-coin', 'var(--i-feuille-clair)', 'var(--i-feuille-sombre)', '30%', '26%')}
  ${rad('g-fleur', 'var(--i-fleur-clair)', 'var(--i-fleur)')}
  ${lin('g-pot-terre', '#D89A72', '#9A5F3F')}
  ${lin('g-pot-noir', '#4A5158', '#22272C')}
  ${lin('g-pot-creme', '#EFE4CE', '#B8A88B')}
  ${lin('g-pot-gres', '#AAB7AB', '#6E7C71')}
  ${lin('g-rim-terre', '#E7AE86', '#B87551')}
  ${lin('g-rim-noir', '#5C646C', '#333A40')}
  ${lin('g-rim-creme', '#FAF1DF', '#CDBC9C')}
  ${lin('g-rim-gres', '#C0CCC0', '#84918655')}
  ${rad('g-sol', '#5A4636', '#231A14', '40%', '30%')}
  ${lin('g-tronc', 'var(--i-tronc-clair)', 'var(--i-tronc)')}
  <filter id="f-sol" x="-60%" y="-160%" width="220%" height="420%">
    <feGaussianBlur stdDeviation="3.4"/>
  </filter>
  <filter id="f-relief" x="-25%" y="-25%" width="150%" height="150%">
    <feDropShadow dx="1.2" dy="2.4" stdDeviation="1.9" flood-color="#04120A" flood-opacity=".42"/>
  </filter>`;

function assurerDefs() {
  if (document.getElementById('pousse-defs')) return;
  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'pousse-defs';
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = `<defs>${DEFS}</defs>`;
  document.body.prepend(svg);
}

/* ---------- primitives ---------- */

// Feuille pointée vers le haut, ancrée sur sa base. `courbe` cambre la pointe,
// `veines` dessine la nervation qui, sur plusieurs espèces, est le trait par
// lequel on reconnaît la plante avant même sa silhouette.
function feuille(x, y, angle, L, W, remplissage, o = {}) {
  const { courbe = 0, nervure = null, veines = 0, opaciteNervure = 0.5,
          largeurNervure = 1.6 } = o;
  const d = `M0 0 C ${W} ${-L * 0.3} ${W + courbe} ${-L * 0.72} ${courbe} ${-L}`
          + ` C ${-W + courbe} ${-L * 0.72} ${-W} ${-L * 0.3} 0 0 Z`;
  let dedans = '';
  if (nervure) {
    dedans += `<path d="M0 -4 Q${courbe * 0.4} ${-L * 0.55} ${courbe * 0.85} ${-L + 6}"
      fill="none" stroke="${nervure}" stroke-width="${largeurNervure}"
      stroke-linecap="round" opacity="${opaciteNervure}"/>`;
    for (let i = 1; i <= veines; i++) {
      const t = i / (veines + 1);
      const cy = -L * (0.18 + t * 0.62);
      const cx = courbe * (0.4 + t * 0.4);
      const ouverture = W * (1 - t * 0.55) * 0.72;
      dedans += `<path d="M${cx} ${cy} q${ouverture * 0.6} ${-L * 0.04} ${ouverture} ${-L * 0.1}
        M${cx} ${cy} q${-ouverture * 0.6} ${-L * 0.04} ${-ouverture} ${-L * 0.1}"
        fill="none" stroke="${nervure}" stroke-width="${largeurNervure * 0.72}"
        stroke-linecap="round" opacity="${opaciteNervure * 0.85}"/>`;
    }
  }
  // Le liseré clair sur le bord éclairé : c'est lui qui décolle la feuille du fond.
  const relief = `<path d="${d}" fill="none" stroke="var(--i-lueur)" stroke-width="1"
    opacity=".22"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    <path d="${d}" fill="${remplissage}"/>${relief}${dedans}</g>`;
}

// Ruban suivant une courbe de Bezier, effile aux deux bouts. Une feuille
// arquee ne s'obtient pas en penchant une feuille droite : il faut que la
// nervure elle-meme soit courbe, sinon on dessine un yucca.
function ruban(p0, p1, p2, W, remplissage, o = {}) {
  const { onde = 0, n = 22, base = 0.12 } = o;
  const pt = t => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
                   (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  const gauche = [], droite = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y] = pt(t);
    const [xa, ya] = pt(Math.min(1, t + 0.02));
    const [xb, yb] = pt(Math.max(0, t - 0.02));
    let dx = xa - xb, dy = ya - yb;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    // Epaisseur : nulle aux extremites, maximale au tiers. L'onde donne le
    // bord gaufre des frondes d'asplenium.
    const w = W * Math.sin(Math.PI * (base + t * (1 - base * 1.4)))
                * (1 + onde * Math.sin(t * 13));
    gauche.push(`${(x - dy * w).toFixed(1)} ${(y + dx * w).toFixed(1)}`);
    droite.push(`${(x + dy * w).toFixed(1)} ${(y - dx * w).toFixed(1)}`);
  }
  const d = `M${gauche.join(' L')} L${droite.reverse().join(' L')} Z`;
  const nervure = `M${p0[0]} ${p0[1]} Q${p1[0]} ${p1[1]} ${p2[0]} ${p2[1]}`;
  return `<path d="${d}" fill="${remplissage}"/>
    <path d="${d}" fill="none" stroke="var(--i-lueur)" stroke-width=".9" opacity=".2"/>
    ${o.nervure ? `<path d="${nervure}" fill="none" stroke="${o.nervure}"
      stroke-width="${o.largeurNervure || 1.8}" stroke-linecap="round"
      opacity="${o.opaciteNervure ?? .8}"/>` : ''}`;
}

function tige(x1, y1, x2, y2, courbe = 0, largeur = 2.6) {
  return `<path d="M${x1} ${y1} Q${(x1 + x2) / 2 + courbe} ${(y1 + y2) / 2} ${x2} ${y2}"
    fill="none" stroke="var(--i-feuille-sombre)" stroke-width="${largeur}"
    stroke-linecap="round"/>`;
}

// Pot vu très légèrement de dessus. Il se dessine en DEUX temps : le corps
// passe DERRIÈRE la plante, la lèvre avant repasse DEVANT. C'est ce que fait
// un vrai pot — on voit son bord devant les tiges qui plongent dans la terre.
// Tout mettre devant, comme au premier jet, colle la plante au fond.
function potArriere(teinte = 'terre', l = 38, h = 56, y = 132) {
  const bas = l * 0.76;
  const yb = y + h;
  return `
    <ellipse cx="80" cy="${yb + 9}" rx="${l * 1.05}" ry="7" fill="#04120A"
      opacity=".5" filter="url(#f-sol)"/>
    <path d="M${80 - l} ${y} Q${80 - l} ${y + h * 0.7} ${80 - bas} ${yb}
             Q80 ${yb + 7} ${80 + bas} ${yb}
             Q${80 + l} ${y + h * 0.7} ${80 + l} ${y} Z" fill="url(#g-pot-${teinte})"/>
    <path d="M${80 - l} ${y} Q${80 - l} ${y + h * 0.7} ${80 - bas} ${yb}
             Q${80 - bas * 0.4} ${yb + 5} ${80 - bas * 0.1} ${yb + 6}
             L${80 - l * 0.34} ${y} Z" fill="var(--i-lueur)" opacity=".13"/>
    <ellipse cx="80" cy="${y}" rx="${l + 3}" ry="7.5" fill="url(#g-rim-${teinte})"/>
    <ellipse cx="80" cy="${y + 1.5}" rx="${l - 1.5}" ry="5.4" fill="url(#g-sol)"/>`;
}

function potAvant(teinte = 'terre', l = 38, y = 132) {
  return `
    <path d="M${80 - l - 3} ${y} a ${l + 3} 7.5 0 0 0 ${(l + 3) * 2} 0 Z"
      fill="url(#g-rim-${teinte})"/>
    <path d="M${80 - l - 3} ${y} a ${l + 3} 7.5 0 0 0 ${(l + 3) * 2} 0"
      fill="none" stroke="var(--i-lueur)" stroke-width="1" opacity=".18"/>`;
}

// Compose une plante : pot derrière, feuillage au milieu avec son ombre
// portée, lèvre du pot devant.
// `devant` sert aux tiges qui RETOMBENT par-dessus le bord : elles ne
// plongent pas dans la terre, la lèvre du pot ne doit donc pas les couper.
function enPot(teinte, l, h, y, contenu, devant = '') {
  return potArriere(teinte, l, h, y)
    + `<g filter="url(#f-relief)">${contenu}</g>`
    + potAvant(teinte, l, y)
    + (devant ? `<g filter="url(#f-relief)">${devant}</g>` : '');
}

// Point et tangente d'une quadratique — sert à poser des segments le long
// d'une courbe en les orientant dans son sens.
const bez = (p0, p1, p2, t) => [
  (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
  (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];

function capT(p0, p1, p2, t) {
  const [xa, ya] = bez(p0, p1, p2, Math.min(1, t + 0.02));
  const [xb, yb] = bez(p0, p1, p2, Math.max(0, t - 0.02));
  return Math.atan2(ya - yb, xa - xb) * 180 / Math.PI + 90;
}

/* ---------- une fonction par plante ---------- */

const DESSINS = {
  // Monstera adansonii est une LIANE : une tige qui monte en serpentant, des
  // feuilles alternées tenues à bout de pétiole, allongées et percées de
  // grands trous ovales le long de la nervure. Dessinée en bouquet, elle
  // devenait un jeune deliciosa.
  'monstera-adansonii': () => {
    const trou = (cx, cy, rx, ry, rot) => {
      const r = rot * Math.PI / 180;
      const dx = rx * Math.cos(r), dy = rx * Math.sin(r);
      return `M ${(cx - dx).toFixed(1)} ${(cy - dy).toFixed(1)}`
           + ` A ${rx.toFixed(1)} ${ry.toFixed(1)} ${rot} 1 0 ${(cx + dx).toFixed(1)} ${(cy + dy).toFixed(1)}`
           + ` A ${rx.toFixed(1)} ${ry.toFixed(1)} ${rot} 1 0 ${(cx - dx).toFixed(1)} ${(cy - dy).toFixed(1)} Z`;
    };
    // Limbe allonge, et TROUE en deux rangees le long de la nervure : sur une
    // adansonii les fenestrations occupent presque toute la demi-feuille.
    // Deux trous par cote donnaient une feuille grignotee, pas fenestree.
    const limbe = (L, W) => `M0 0 C ${W} ${-L * 0.22} ${W * 0.88} ${-L * 0.78} 0 ${-L}`
      + ` C ${-W * 0.88} ${-L * 0.78} ${-W} ${-L * 0.22} 0 0 Z`
      + [[0.44, 0.26, -30], [0.46, 0.45, -22], [0.38, 0.63, -16], [0.26, 0.79, -10]]
          .map(([fx, fy, r]) => trou(W * fx, -L * fy, W * 0.30, L * 0.052, r)).join('')
      + [[-0.44, 0.33, 30], [-0.46, 0.52, 22], [-0.36, 0.70, 16], [-0.24, 0.85, 10]]
          .map(([fx, fy, r]) => trou(W * fx, -L * fy, W * 0.28, L * 0.048, r)).join('');

    // Feuille au bout de son pétiole : c'est ce vide entre tige et limbe qui
    // fait lire une liane.
    const rameau = (x, y, a, L, g) => {
      const rad = (a - 90) * Math.PI / 180;
      const r = L * 0.26;
      const bx = x + r * Math.cos(rad), by = y + r * Math.sin(rad);
      const d = limbe(L, L * 0.42);
      return `<path d="M${x} ${y} L${bx.toFixed(1)} ${by.toFixed(1)}" stroke="var(--i-feuille-sombre)"
          stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <g transform="translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${a})">
          <path d="${d}" fill="${g}" fill-rule="evenodd"/>
          <path d="${d}" fill="none" fill-rule="evenodd" stroke="var(--i-lueur)"
            stroke-width=".9" opacity=".2"/>
          <path d="M0 -4 L0 ${-L + 6}" fill="none" stroke="var(--i-ombre-vert)"
            stroke-width="1.5" stroke-linecap="round" opacity=".4"/>
        </g>`;
    };

    // Jeune adansonii : PLUSIEURS tiges qui se separent pres de la base, pas
    // une liane unique portant des feuilles etagees. Et chaque limbe RETOMBE
    // au bout de sa tige — l'angle depasse l'horizontale. Une feuille dessinee
    // a l'horizontale a l'air soutenue par un fil.
    const tigeFeuille = ([b, c, t, a, L, g], largeur = 2.9) =>
      `<path d="M${b[0]} ${b[1]} Q${c[0]} ${c[1]} ${t[0]} ${t[1]}" fill="none"
         stroke="var(--i-feuille-sombre)" stroke-width="${largeur}"
         stroke-linecap="round"/>` + rameau(t[0], t[1], a, L, g);

    // La couronne : des tiges serrées qui montent depuis le centre du pot.
    const couronne = [
      [[78, 134], [58, 112], [50, 88], 198, 35, 'url(#g-feuille-b)'],
      [[80, 134], [104, 112], [112, 88], 162, 33, 'url(#g-feuille)'],
      [[81, 133], [71, 98], [66, 66], 190, 33, 'url(#g-feuille)'],
      [[80, 133], [93, 96], [98, 62], 170, 31, 'url(#g-feuille-c)'],
      [[80, 132], [81, 92], [82, 48], 182, 28, 'url(#g-feuille-b)'],
    ].map(b => tigeFeuille(b)).join('');

    // ⭐ La retombée. C'est elle qui fait lire une adansonii plutôt qu'un
    // philodendron quelconque : une tige passe PAR-DESSUS le bord et pend le
    // long du pot. Elle va dans la couche `devant`, sinon le pot la masque.
    const retombee = `<path d="M86 130 Q124 138 128 160" fill="none"
        stroke="var(--i-feuille-sombre)" stroke-width="2.6" stroke-linecap="round"/>`
      + tigeFeuille([[128, 160], [126, 172], [124, 184], 178, 26, 'url(#g-feuille)'], 2.3)
      + rameau(128, 158, 128, 22, 'url(#g-feuille-b)');

    return enPot('terre', 34, 50, 134, couronne, retombee);
  },

  'fittonia': () => {
    // Moins de feuilles, plus grandes, et deux rouges alternes : sans ce
    // contraste les feuilles se confondent et le coussin devient un chou.
    // Le feuillage est ROUGE, pas vert — c'est ce par quoi on la reconnait
    // avant sa silhouette, qui n'a rien de distinctif.
    const etage = (rangs, y) => rangs.map(([a, L], i) =>
      feuille(80 + a * 0.26, y, a, L, L * 0.55,
        i % 2 ? 'url(#g-fittonia)' : 'url(#g-fittonia-b)', {
          nervure: 'var(--i-fittonia-nervure)', veines: 3,
          opaciteNervure: .95, largeurNervure: 1.8,
        })).join('');
    return enPot('creme', 32, 42, 136, `
      ${etage([[-50, 46], [-24, 52], [2, 54], [28, 51], [54, 45]], 124)}
      ${etage([[-72, 36], [-40, 42], [-6, 44], [28, 42], [60, 35]], 133)}`);
  },

  // Pilea : des disques bombés, chacun tenu par son pétiole central.
  'pilea-peperomioides': (petit = false) => {
    // Les petioles partent tous de la base et s'ouvrent en eventail. Les
    // feuilles exterieures sont PLUS BASSES que les centrales : passe une
    // certaine longueur, le petiole plie. Toutes a la meme hauteur donnaient
    // un bouquet tenu a la main.
    // Un pilea fourni se CHEVAUCHE : les disques se recouvrent en partie, à
    // des hauteurs et des inclinaisons différentes. Espacés proprement, ils
    // ressemblaient à un jeu de palets.
    // La gravite, franchement : plus une feuille est loin de la base, plus
    // elle DESCEND et plus elle s'aplatit — un disque vu de biais parce que
    // son petiole a plie. Les centrales restent hautes et rondes. C'est cet
    // ecart entre le centre dresse et la peripherie tombante qui fait le
    // port d'un pilea ; toutes a la meme hauteur, c'etait un bouquet.
    // ⚠️ Ne PAS repartir les feuilles regulierement autour du centre : une
    // couronne symetrique se lit comme une marguerite, pas comme un pilea.
    // Ici les tailles varient du simple au double, un cote est plus charge
    // que l'autre, et rien n'a de vis-a-vis. C'est l'irregularite qui fait
    // vivant — la gravite seule ne suffisait pas.
    const disques = petit
      ? [[56, 94, 15, .90], [78, 66, 13, .94], [100, 96, 11, .70], [68, 116, 12, .62]]
      : [[36, 88, 15, .74], [48, 58, 18, .88], [72, 46, 20, .96], [98, 58, 16, .86],
         [88, 82, 19, .95], [118, 84, 13, .72], [126, 116, 11, .60],
         [62, 108, 17, .70], [96, 124, 13, .58], [42, 122, 12, .64]];
    const y0 = petit ? 142 : 132;
    // Feuille peltée : le pétiole s'attache au CENTRE du disque, et les
    // nervures en rayonnent. C'est ce faisceau qui fait reconnaître un pilea —
    // sans lui, un disque vert n'est qu'un jeton. `ap` aplatit le disque pour
    // les feuilles vues de biais.
    const coin = (x, y, r, ap = 0.94, phase = 0) => {
      // Nervures COURTES, discretes, et decalees d'une feuille a l'autre.
      // Sept rayons reguliers jusqu'au bord, identiques partout, donnaient
      // des roues de charrette — le defaut se voit surtout en grand.
      const nervures = [0, 72, 144, 216, 288].map(a => {
        const t = (a + phase) * Math.PI / 180;
        const L = r * (0.52 + 0.10 * Math.abs(Math.cos(t)));
        return `<path d="M${x} ${y} L${(x + L * Math.cos(t)).toFixed(1)}
          ${(y + L * ap * Math.sin(t)).toFixed(1)}" stroke="var(--i-lueur)"
          stroke-width=".8" opacity=".17" stroke-linecap="round" fill="none"/>`;
      }).join('');
      return `
      <ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * ap).toFixed(1)}" fill="url(#g-coin)"/>
      ${nervures}
      <ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * ap).toFixed(1)}" fill="none"
        stroke="var(--i-lueur)" stroke-width="1" opacity=".24"/>
      <ellipse cx="${x - r * 0.3}" cy="${y - r * 0.34}" rx="${r * 0.4}" ry="${r * 0.26}"
        fill="var(--i-lueur)" opacity=".14" transform="rotate(-24 ${x} ${y})"/>
      <circle cx="${x}" cy="${y}" r="${r * 0.13}" fill="var(--i-feuille-sombre)" opacity=".8"/>`;
    };
    return enPot(petit ? 'gres' : 'creme', petit ? 26 : 34, petit ? 34 : 48, y0, `
      ${disques.map(([x, y]) => tige(80, y0 - 4, x, y, (x - 80) * 0.95, 2.1)).join('')}
      ${disques.map(([x, y, r, ap], i) => coin(x, y, r, ap, i * 29)).join('')}`);
  },

  // Sansevieria : lames raides, marge jaune, marbrures claires en travers.
  'dracaena-trifasciata': () => {
    const lames = [[-25, 94], [-12, 114], [0, 126], [12, 110], [25, 90],
                   [-18, 76], [18, 72]];
    const lame = (a, L, i) => {
      const x = 80 + a * 0.5, W = 9;
      const marbrures = [0.3, 0.5, 0.7].map(t => `
        <path d="M${-W * 0.75} ${-L * t} Q0 ${-L * t - 3} ${W * 0.75} ${-L * t}"
          fill="none" stroke="var(--i-sanse-marbrure)" stroke-width="2.6"
          stroke-linecap="round" opacity=".45"/>`).join('');
      return `<g transform="translate(${x} ${134}) rotate(${a})">
        ${feuille(0, 0, 0, L, W + 2.4, 'var(--i-jaune)').replace(/<g[^>]*>|<\/g>/g, '')}
        ${feuille(0, 0, 0, L - 3, W, i % 2 ? 'url(#g-sanse)' : 'url(#g-feuille-c)')
          .replace(/<g[^>]*>|<\/g>/g, '')}
        ${marbrures}</g>`;
    };
    return enPot('noir', 30, 48, 136,
      lames.map(([a, L], i) => lame(a, L, i)).join(''));
  },

  // Opuntia : des raquettes plates, et les aréoles en quinconce qui la datent.
  'cactus': () => {
    const areoles = (cx, cy, rx, ry, rot) => {
      let out = '';
      for (let i = -2; i <= 2; i++) {
        for (let j = -2; j <= 2; j++) {
          const dx = (i + (j % 2 ? 0.5 : 0)) * rx * 0.36;
          const dy = j * ry * 0.32;
          if ((dx / rx) ** 2 + (dy / ry) ** 2 > 0.62) continue;
          out += `<circle cx="${(cx + dx).toFixed(1)}" cy="${(cy + dy).toFixed(1)}" r="1.7"
            fill="var(--i-areole)" opacity=".9"
            transform="rotate(${rot} ${cx} ${cy})"/>`;
        }
      }
      return out;
    };
    const pad = (cx, cy, rx, ry, rot) => `
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#g-pad)"
        transform="rotate(${rot} ${cx} ${cy})"/>
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none"
        stroke="var(--i-lueur)" stroke-width="1" opacity=".2"
        transform="rotate(${rot} ${cx} ${cy})"/>
      ${areoles(cx, cy, rx, ry, rot)}`;
    return enPot('terre', 32, 46, 134, `
      ${pad(80, 100, 29, 35, 0)} ${pad(50, 70, 19, 24, -26)} ${pad(112, 64, 18, 23, 24)}`);
  },

  // Chlorophytum : des arcs qui montent puis retombent par-dessus le pot.
  'chlorophytum-comosum': () => {
    const arcs = [[-1, 54, 62, -6], [-1, 44, 74, -26], [-1, 30, 78, -40],
                  [-1, 16, 66, -46], [1, 16, 66, -46], [1, 30, 78, -40],
                  [1, 44, 74, -26], [1, 54, 62, -6], [-1, 8, 52, -52], [1, 8, 52, -52]];
    // La couronne doit etre DANS le pot, pas au-dessus : `potAvant` est
    // dessine apres le contenu, donc la base des feuilles se cache derriere.
    // Posee a 116 alors que le pot commence a 126, la plante levitait.
    const crown = [80, 131];
    const corps = arcs.map(([dir, R, H, fin], i) => {
      const p2 = [crown[0] + dir * R, crown[1] - fin * -1];
      return ruban(crown, [crown[0] + dir * R * 0.35, crown[1] - H], p2, 5.4,
        i % 2 ? 'url(#g-feuille)' : 'url(#g-feuille-b)',
        { nervure: 'var(--i-creme-feuille)', largeurNervure: 1.9, opaciteNervure: .75 });
    }).join('');
    const rejet = [[-1, 16, 20], [1, 16, 20], [-1, 9, 22], [1, 9, 22]].map(([d, R, H]) =>
      ruban([140, 178], [140 + d * R * 0.4, 178 - H], [140 + d * R, 178 - H * 0.15], 2.6,
        'url(#g-feuille)', { nervure: 'var(--i-creme-feuille)', largeurNervure: .9 })).join('');
    return enPot('gres', 28, 42, 126, corps,
      `<path d="M108 120 Q142 140 140 178" stroke="var(--i-feuille-sombre)" stroke-width="1.8"
        fill="none" stroke-linecap="round"/>${rejet}`);
  },

  // Asplenium nidus : de larges frondes entieres au bord gaufre, en rosette
  // autour d'un coeur. Des lames etroites en feraient un dracaena.
  'asplenium-nidus': () => {
    // Une fougere nid d'oiseau n'est pas un agave : ses frondes sont LARGES,
    // en ruban, et s'evasent en rosette au lieu de pointer vers le haut. La
    // largeur ne suit pas la hauteur — sinon les frondes exterieures, courtes,
    // deviennent des aiguilles. D'ou le plancher.
    const coeur = [80, 142];
    const frondes = [[-1, 76, 44], [1, 78, 42], [-1, 58, 76], [1, 60, 74],
                     [-1, 34, 104], [1, 36, 102], [-1, 12, 122], [1, 13, 118]];
    const corps = frondes.map(([dir, R, H], i) =>
      ruban(coeur, [coeur[0] + dir * R * 0.34, coeur[1] - H * 0.72],
            [coeur[0] + dir * R, coeur[1] - H], Math.max(14, H * 0.30),
            i % 3 ? 'url(#g-fronde)' : 'url(#g-feuille-b)',
            // « Crispy Wave » est le cultivar a bord ondule : l'onde est le
            // trait qui nomme la plante, elle doit se voir.
            { onde: 0.34, n: 42, nervure: 'var(--i-ombre-vert)',
              largeurNervure: 2.6, opaciteNervure: .6 })).join('');
    return enPot('creme', 30, 42, 142, corps);
  },

  // Pachira : trois brins tressés, et des feuilles palmées à cinq folioles.
  'pachira-aquatica': (teinte = 'noir') => {
    const brin = (dephasage, couleur) => {
      let d = 'M80 130';
      for (let i = 1; i <= 4; i++) {
        const y = 130 - i * 17;
        const x = 80 + Math.sin(i * 1.6 + dephasage) * 9;
        d += ` Q${80 + Math.sin((i - 0.5) * 1.6 + dephasage) * 11} ${y + 8} ${x} ${y}`;
      }
      return `<path d="${d}" fill="none" stroke="${couleur}" stroke-width="6.5"
        stroke-linecap="round"/>`;
    };
    const palme = (x, y, taille) => [-78, -40, 0, 40, 78].map((a, i) =>
      feuille(x, y, a, taille * (i === 2 ? 1.14 : i % 2 ? 0.84 : 1), taille * 0.27,
        i % 2 ? 'url(#g-feuille-b)' : 'url(#g-feuille)',
        { courbe: a * 0.1, nervure: 'var(--i-ombre-vert)', opaciteNervure: .3 })).join('');
    return enPot(teinte, 32, 48, 132, `
      ${brin(0, 'var(--i-tronc)')}${brin(2.1, 'url(#g-tronc)')}${brin(4.2, 'var(--i-tronc-clair)')}
      ${palme(54, 70, 32)}${palme(106, 66, 30)}${palme(80, 74, 26)}${palme(80, 50, 34)}`);
  },

  // Schlumbergera : des segments plats et crantés enfilés le long d'une
  // courbe qui monte puis RETOMBE par-dessus le bord du pot — c'est la chute
  // qui la distingue d'un cactus du désert. Les fleurs sortent des pointes,
  // dans le sens de la chaîne.
  'schlumbergera': () => {
    const segment = (x, y, rot, i) => {
      const d = `M-9 0 C-11 -6 -10 -12 -6.2 -15 L-5 -19.5 L-1.6 -16 L1.6 -19.5
                 L5 -15 C10 -12 11 -6 9 0 C4.5 3.6 -4.5 3.6 -9 0 Z`;
      return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})">
        <path d="${d}" fill="${i % 2 ? 'url(#g-feuille)' : 'url(#g-feuille-b)'}"/>
        <path d="${d}" fill="none" stroke="var(--i-lueur)" stroke-width=".8" opacity=".2"/>
        <path d="M0 1.5 L0 -14" stroke="var(--i-ombre-vert)" stroke-width="1.4"
          fill="none" opacity=".4" stroke-linecap="round"/></g>`;
    };
    const fleur = (x, y, rot) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})
        rotate(${rot.toFixed(1)})">
      <ellipse cx="0" cy="-5" rx="3.4" ry="6" fill="var(--i-fleur)" opacity=".75"/>
      ${[-50, -30, -10, 10, 30, 50].map(a =>
        `<ellipse cx="0" cy="-15" rx="3" ry="9.5" fill="url(#g-fleur)"
          transform="rotate(${a})"/>`).join('')}
      ${[-22, 0, 22].map(a =>
        `<ellipse cx="0" cy="-12.5" rx="2.2" ry="7" fill="var(--i-fleur-clair)"
          opacity=".9" transform="rotate(${a})"/>`).join('')}
      <circle cx="0" cy="-23" r="1.7" fill="var(--i-fleur-coeur)"/></g>`;

    const chaine = (p0, p1, p2, n) => {
      let svg = '';
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const [x, y] = bez(p0, p1, p2, t);
        svg += segment(x, y, capT(p0, p1, p2, t), i);
      }
      const [bx, by] = bez(p0, p1, p2, 1);
      return { svg, fleur: fleur(bx, by, capT(p0, p1, p2, 1)) };
    };

    // Un Schlumbergera adulte est une MASSE : dix bras partent du même point
    // et rayonnent dans toutes les directions, les plus longs basculant sous
    // leur poids jusqu'en dessous du bord. Cinq bras donnaient une plante
    // maigre — c'est la densité qui fait l'espèce, pas la courbe d'un bras.
    // Les longueurs sont volontairement inégales : un buisson régulier ment.
    // Aucun bras n'a de vis-a-vis : les longueurs, les hauteurs de chute et
    // les nombres de segments different d'un cote a l'autre. Des paires
    // miroir donnaient un crabe symetrique, le meme defaut que la couronne
    // reguliere du pilea.
    const bras = [
      chaine([76, 126], [30, 108], [18, 146], 6),
      chaine([84, 126], [128, 100], [136, 130], 5),
      chaine([77, 122], [46, 84], [26, 104], 6),
      chaine([83, 123], [112, 92], [130, 118], 6),
      chaine([78, 120], [60, 72], [52, 88], 4),
      chaine([82, 120], [104, 82], [120, 74], 5),
      chaine([79, 118], [70, 78], [66, 56], 5),
      chaine([81, 119], [92, 88], [98, 66], 3),
      chaine([80, 117], [76, 84], [88, 48], 4),
      chaine([80, 121], [90, 100], [104, 96], 3),
    ];
    // Fleur au bout de presque tous les bras : sur la référence, elles sont
    // aussi nombreuses que les tiges. Le bras court du centre reste nu.
    return enPot('terre', 28, 40, 128,
      bras.map(b => b.svg).join('')
      + [0, 1, 2, 3, 5, 6, 8].map(i => bras[i].fleur).join(''));
  },
};

/* ---------- table de correspondance ---------- */

/* ═══════════════════════════════════════════════════════════════════
   DESSIN PARAMÉTRIQUE
   ═══════════════════════════════════════════════════════════════════
   Une espèce sans dessin écrit à la main peut être décrite par des
   PARAMÈTRES — nombre de feuilles, angles, longueurs, courbure, teintes —
   et rendue par les mêmes primitives que les onze autres. Le style est
   donc cohérent par construction : le modèle ne dessine rien, il choisit
   des nombres, et c'est ce fichier qui dessine.

   Le plafond est le vocabulaire ci-dessous. Une fenestration de Monstera,
   une raquette de cactus ou un tronc tressé restent du code écrit à la
   main : ils ne se paramètrent pas. Ce générateur couvre les rosettes,
   les touffes, les frondes arquées et les feuilles rondes — soit la
   grande majorité des plantes d'intérieur. */

const REMPLISSAGES = {
  claire: 'url(#g-feuille)', moyenne: 'url(#g-feuille-b)',
  sombre: 'url(#g-feuille-c)', fronde: 'url(#g-fronde)',
  panachee: 'url(#g-sanse)', rouge: 'url(#g-fittonia)',
  rouge_sombre: 'url(#g-fittonia-b)', ronde: 'url(#g-coin)',
  bleutee: 'url(#g-bleutee)', argentee: 'url(#g-argentee)',
  pourpre: 'url(#g-pourpre)', lime: 'url(#g-lime)',
  panachee_blanche: 'url(#g-panachee-blanche)', bronze: 'url(#g-bronze)',
  rose: 'url(#g-rose-feuille)',
};

const NERVURES = {
  aucune: null, sombre: 'var(--i-ombre-vert)',
  claire: 'var(--i-creme-feuille)', rose: 'var(--i-rose)',
  jaune: 'var(--i-jaune)', argent: 'var(--i-argent-clair)',
  pourpre: 'var(--i-pourpre-clair)', blanche: 'var(--i-panache-clair)',
};

const POTS = ['terre', 'creme', 'gres', 'noir'];

// Bornes. Un modèle qui rend 400 pour une longueur ne doit pas produire une
// feuille qui sort du cadre : on serre plutôt que de faire confiance.
const borne = (v, min, max, defaut) =>
  Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : defaut;

// Le cadre fait 160 × 210. Une feuille de 100 posée a 80 degres sort par le
// cote : borner la longueur ne suffit pas, il faut la borner SELON L'ANGLE.
// Sans ca, plus le modele ecarte les feuilles, plus il les tronque.
const MARGE = 10;
function contenir(base, angle, L) {
  const rad = (angle - 90) * Math.PI / 180;
  const dx = Math.cos(rad), dy = Math.sin(rad);
  let max = L;
  if (dx > 0.01) max = Math.min(max, (160 - MARGE - base[0]) / dx);
  if (dx < -0.01) max = Math.min(max, (MARGE - base[0]) / dx);
  if (dy < -0.01) max = Math.min(max, (MARGE - base[1]) / dy);
  return Math.max(14, max);
}

function disque(x, y, r, ap = 0.94, phase = 0) {
  const nervures = [0, 72, 144, 216, 288].map(a => {
    const t = (a + phase) * Math.PI / 180;
    const L = r * 0.58;
    return `<path d="M${x} ${y} L${(x + L * Math.cos(t)).toFixed(1)}
      ${(y + L * ap * Math.sin(t)).toFixed(1)}" stroke="var(--i-lueur)"
      stroke-width=".8" opacity=".17" stroke-linecap="round" fill="none"/>`;
  }).join('');
  return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * ap).toFixed(1)}"
      fill="url(#g-coin)"/>${nervures}
    <ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * ap).toFixed(1)}" fill="none"
      stroke="var(--i-lueur)" stroke-width="1" opacity=".24"/>
    <circle cx="${x}" cy="${y}" r="${r * 0.13}" fill="var(--i-feuille-sombre)"
      opacity=".8"/>`;
}

export function dessinParametrique(d = {}) {
  const pot = d.pot || {};
  const teinte = POTS.includes(pot.teinte) ? pot.teinte : 'terre';
  const largeur = borne(pot.largeur, 22, 40, 32);
  const hauteur = borne(pot.hauteur, 30, 56, 44);
  const yPot = 136;
  const base = [80, yPot - 4];

  // Les plus écartées derrière, les plus dressées devant : sans cet ordre
  // les feuilles centrales passent sous les extérieures et la touffe
  // s'aplatit.
  const feuilles = (Array.isArray(d.feuilles) ? d.feuilles : [])
    .slice(0, 14)
    .map((f, i) => ({ ...f, i }))
    .sort((a, b) => Math.abs(borne(b.angle, -95, 95, 0)) - Math.abs(borne(a.angle, -95, 95, 0)));

  const corps = feuilles.map(f => {
    const angle = borne(f.angle, -95, 95, 0);
    const L = contenir(base, borne(f.angle, -95, 95, 0),
                       borne(f.longueur, 16, 108, 50));
    const large = borne(f.largeur, 0.12, 0.75, 0.34);
    const remplissage = REMPLISSAGES[f.teinte] || REMPLISSAGES.moyenne;
    const nervure = NERVURES[f.nervure] ?? null;
    const rad = (angle - 90) * Math.PI / 180;

    if (f.forme === 'disque') {
      // Feuille peltée au bout d'un pétiole : le pilea et ses cousines.
      const r = borne(f.longueur, 10, 26, 18);
      // Le disque a un rayon : c'est son BORD qui doit rester dans le cadre,
      // pas son centre. On retire donc le rayon de la portee autorisee.
      const dist = Math.min(borne(f.distance, 24, 78, 48),
                            contenir(base, angle, 78) - r);
      const x = base[0] + dist * Math.cos(rad);
      const y = base[1] + dist * Math.sin(rad);
      return tige(base[0], base[1], x, y, (x - base[0]) * 0.6, 2.1)
        + disque(x, y, r, borne(f.aplat, 0.7, 1, 0.9), (f.i * 29) % 360);
    }

    if (f.forme === 'ruban') {
      // Fronde arquée : elle monte, bascule, puis retombe.
      const retombee = borne(f.retombee, 0, 0.9, 0.35);
      const tip = [base[0] + L * Math.cos(rad), base[1] + L * Math.sin(rad) * (1 - retombee)];
      const ctrl = [base[0] + L * 0.34 * Math.cos(rad), base[1] + L * 0.78 * Math.sin(rad)];
      return ruban(base, ctrl, tip, Math.max(9, L * large), remplissage, {
        onde: borne(f.onde, 0, 0.4, 0), n: 34,
        nervure, largeurNervure: 2.2, opaciteNervure: 0.55,
      });
    }

    // Défaut : une feuille pointue partant de la base.
    return feuille(base[0] + borne(f.decalage, -14, 14, 0), base[1], angle, L, L * large,
      remplissage, {
        courbe: borne(f.courbe, -22, 22, 0), nervure,
        veines: borne(f.veines, 0, 4, 0),
        opaciteNervure: 0.55, largeurNervure: 1.7,
      });
  }).join('');

  return enPot(teinte, largeur, hauteur, yPot, corps);
}

const PAR_CLE = {
  'monstera-adansonii': () => DESSINS['monstera-adansonii'](),
  'fittonia': () => DESSINS['fittonia'](),
  'pilea-sugar': () => DESSINS['pilea-peperomioides'](false),
  'petit-pilea': () => DESSINS['pilea-peperomioides'](true),
  'sansevieria': () => DESSINS['dracaena-trifasciata'](),
  'cactus-raquette': () => DESSINS['cactus'](),
  'plante-araignee': () => DESSINS['chlorophytum-comosum'](),
  'fougere-crispy-wave': () => DESSINS['asplenium-nidus'](),
  'pachira-1': () => DESSINS['pachira-aquatica']('noir'),
  'pachira-2': () => DESSINS['pachira-aquatica']('creme'),
  'cactus-de-noel': () => DESSINS['schlumbergera'](),
};

// Repli : une plante inconnue reste dessinée plutôt que trouée.
function generique() {
  return enPot('terre', 34, 50, 134,
    [[-48, 70], [-22, 86], [4, 92], [30, 82], [54, 66]]
      .map(([a, L], i) => feuille(80, 132, a, L, L * 0.34,
        i % 2 ? 'url(#g-feuille)' : 'url(#g-feuille-b)',
        { nervure: 'var(--i-ombre-vert)', opaciteNervure: .3 })).join(''));
}

export function illustration(cle, espece, parametres) {
  assurerDefs();
  // Ordre de priorite : un dessin ecrit a la main gagne toujours ; sinon
  // les parametres generes ; sinon la silhouette de repli ; sinon le
  // dessin generique.
  const f = PAR_CLE[cle]
    || (parametres ? () => dessinParametrique(parametres) : null)
    || (espece && DESSINS[espece])
    || generique;
  return `<svg class="illus" viewBox="0 0 160 210" xmlns="${NS}"
            aria-hidden="true" focusable="false">${f()}</svg>`;
}
