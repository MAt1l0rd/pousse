// Genere par tools/gen_mock.py — ne pas editer a la main.
// Les echeances viennent du vrai moteur (api/moteur.py), donc les
// formes sont celles que l'API renverra.
const FIGE = '2026-08-31';
// La demo suit le calendrier : toutes ses dates glissent jusqu'a aujourd'hui.
const deux = n => String(n).padStart(2, '0');
const jourLocal = d => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const JOUR = jourLocal(new Date());
const ECART = Math.round((Date.parse(JOUR) - Date.parse(FIGE)) / 864e5);
const glisse = d => new Date(Date.parse(d) + ECART * 864e5).toISOString().slice(0, 10);
// Intervalles calcules pour l'ete : la demo n'affiche donc pas de saison.
export const SAISON = '';
export const PIECES = ["Salon", "Cuisine", "Chambre", "Salle de bain"];
const FIGEES = [
  {
    "id": 1,
    "cle": "philodendron-brasil",
    "nom": "Philodendron Brasil",
    "espece": "Philodendron hederaceum",
    "nom_fr": "Philodendron grimpant",
    "piece": "Salon",
    "emplacement": "Table basse",
    "emplacement_lumiere": "Forte (soleil direct)",
    "photo": null,
    "portrait": "exemples/philodendron-brasil.webp",
    "portrait_carte": "exemples/philodendron-brasil.carte.webp",
    "pot": "Ceramique vernissee 15 cm",
    "lumiere_badge": "☀️ Moyenne à vive · 🚫 soleil direct",
    "lumiere_texte": "Lumière moyenne à vive indirecte. Fenêtre est/ouest idéale. Jamais de soleil direct prolongé.",
    "arrosage_comment": "Environ 400 ml. Laisser sécher les 2-3 premiers cm. Arroser par le haut jusqu'à écoulement.",
    "toxique_animaux": true,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 7,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "9 j"
          },
          {
            "libelle": "pot 15 cm",
            "valeur": "×0,9"
          },
          {
            "libelle": "ceramique vernissee",
            "valeur": "×1,05"
          },
          {
            "libelle": "forte lumiere",
            "valeur": "×0,85"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-23",
        "etat": "a_verifier",
        "oublie_le": "2026-09-03",
        "jours_depuis": 8,
        "due_le": "2026-08-30",
        "dans_jours": 0,
        "retard_jours": 1,
        "du": true,
        "comment": "Environ 400 ml. Laisser sécher les 2-3 premiers cm. Arroser par le haut jusqu'à écoulement."
      },
      {
        "type": "fertilisation",
        "type_label": "Fertiliser",
        "intervalle_jours": 21,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "21 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-21",
        "dans_jours": 21,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rotation",
        "type_label": "Tourner",
        "intervalle_jours": 14,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "14 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-14",
        "dans_jours": 14,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "nettoyage",
        "type_label": "Nettoyer les feuilles",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-30",
        "dans_jours": 30,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rempotage",
        "type_label": "Rempoter",
        "intervalle_jours": 731,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "24 mois"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-05-05",
        "due_le": "2028-05-05",
        "dans_jours": 613,
        "retard_jours": 0,
        "du": false,
        "comment": null
      }
    ],
    "journal": [
      {
        "id": 1005,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-23",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1004,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-08-19",
        "note": null,
        "symptomes": [],
        "mesures": {
          "hauteur_cm": 22,
          "feuilles": 29
        },
        "photos": []
      },
      {
        "id": 1003,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-07-22",
        "note": "Une feuille presque toute lime.",
        "symptomes": [
          "nouvelles-pousses"
        ],
        "mesures": {
          "hauteur_cm": 20,
          "feuilles": 26
        },
        "photos": []
      },
      {
        "id": 1002,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-06-18",
        "note": null,
        "symptomes": [],
        "mesures": {
          "hauteur_cm": 17,
          "feuilles": 21
        },
        "photos": []
      },
      {
        "id": 1001,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-05-11",
        "note": "Deux nouvelles feuilles depuis le rempotage.",
        "symptomes": [
          "nouvelles-pousses"
        ],
        "mesures": {
          "hauteur_cm": 14,
          "feuilles": 17
        },
        "photos": []
      },
      {
        "id": 1000,
        "type": "rempotage",
        "type_label": "Rempoter",
        "date": "2026-05-05",
        "note": "Coupe basse, terreau + perlite.",
        "symptomes": [],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 2,
    "cle": "pachira-creme",
    "nom": "Pachira (pot crème)",
    "espece": "Pachira aquatica",
    "nom_fr": "Pachira (arbre à argent)",
    "piece": "Salon",
    "emplacement": "Table basse",
    "emplacement_lumiere": "Forte (soleil direct)",
    "photo": null,
    "portrait": "exemples/pachira-creme.webp",
    "portrait_carte": "exemples/pachira-creme.carte.webp",
    "pot": "Ceramique vernissee 16 cm",
    "lumiere_badge": "☀️☀️ Vive indirecte",
    "lumiere_texte": "Lumière vive indirecte. Elle tolère un peu de soleil direct doux, du matin ou de fin de journée, mais pas le plein soleil de midi. En faible lumière elle s'étiole et perd ses feuilles du bas.",
    "arrosage_comment": "Environ 450 ml. Laisser sécher la moitié supérieure du pot. Son tronc stocke de l'eau : le sur-arrosage est de loin la première cause de mort — feuilles jaunes qui tombent, base du tronc qui ramollit. Vider impérativement le cache-pot après arrosage, l'eau qui stagne dessous ne se voit pas.",
    "toxique_animaux": false,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 10,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "12 j"
          },
          {
            "libelle": "pot 16 cm",
            "valeur": "×0,93"
          },
          {
            "libelle": "ceramique vernissee",
            "valeur": "×1,05"
          },
          {
            "libelle": "forte lumiere",
            "valeur": "×0,85"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-22",
        "etat": "ok",
        "oublie_le": "2026-09-06",
        "jours_depuis": 9,
        "due_le": "2026-09-01",
        "dans_jours": 1,
        "retard_jours": 0,
        "du": false,
        "comment": "Environ 450 ml. Laisser sécher la moitié supérieure du pot. Son tronc stocke de l'eau : le sur-arrosage est de loin la première cause de mort — feuilles jaunes qui tombent, base du tronc qui ramollit. Vider impérativement le cache-pot après arrosage, l'eau qui stagne dessous ne se voit pas."
      },
      {
        "type": "fertilisation",
        "type_label": "Fertiliser",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-06",
        "due_le": "2026-09-05",
        "dans_jours": 5,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rotation",
        "type_label": "Tourner",
        "intervalle_jours": 14,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "14 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-14",
        "dans_jours": 14,
        "retard_jours": 0,
        "du": false,
        "comment": "À tourner : sans ça elle se penche franchement vers la fenêtre."
      },
      {
        "type": "nettoyage",
        "type_label": "Nettoyer les feuilles",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-30",
        "dans_jours": 30,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rempotage",
        "type_label": "Rempoter",
        "intervalle_jours": 731,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "24 mois"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2028-08-31",
        "dans_jours": 731,
        "retard_jours": 0,
        "du": false,
        "comment": null
      }
    ],
    "journal": [
      {
        "id": 1007,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-22",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1006,
        "type": "fertilisation",
        "type_label": "Fertiliser",
        "date": "2026-08-06",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 3,
    "cle": "pilea-sugar",
    "nom": "Pilea Sugar",
    "espece": "Pilea peperomioides",
    "nom_fr": "Pilea (plante à monnaie chinoise)",
    "piece": "Cuisine",
    "emplacement": "Rebord de fenêtre",
    "emplacement_lumiere": "Forte (soleil direct)",
    "photo": null,
    "portrait": "exemples/pilea-sugar.webp",
    "portrait_carte": "exemples/pilea-sugar.carte.webp",
    "pot": "Ceramique vernissee 12 cm",
    "lumiere_badge": "☀️☀️ Vive indirecte · 🚫 soleil de midi",
    "lumiere_texte": "Lumière vive indirecte. Pas de soleil direct de midi.",
    "arrosage_comment": "Environ 200 ml. Laisser sécher les 2-3 premiers cm. Feuilles qui tombent = souvent trop d'eau, pas trop peu.",
    "toxique_animaux": false,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 6,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "9 j"
          },
          {
            "libelle": "pot 12 cm",
            "valeur": "×0,78"
          },
          {
            "libelle": "ceramique vernissee",
            "valeur": "×1,05"
          },
          {
            "libelle": "forte lumiere",
            "valeur": "×0,85"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-27",
        "etat": "ok",
        "oublie_le": "2026-09-05",
        "jours_depuis": 4,
        "due_le": "2026-09-02",
        "dans_jours": 2,
        "retard_jours": 0,
        "du": false,
        "comment": "Environ 200 ml. Laisser sécher les 2-3 premiers cm. Feuilles qui tombent = souvent trop d'eau, pas trop peu."
      },
      {
        "type": "fertilisation",
        "type_label": "Fertiliser",
        "intervalle_jours": 28,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "28 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-28",
        "dans_jours": 28,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rotation",
        "type_label": "Tourner",
        "intervalle_jours": 7,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "7 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-07",
        "dans_jours": 7,
        "retard_jours": 0,
        "du": false,
        "comment": "À tourner souvent : elle se penche fortement vers la lumière."
      },
      {
        "type": "nettoyage",
        "type_label": "Nettoyer les feuilles",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-07-29",
        "due_le": "2026-08-28",
        "dans_jours": 0,
        "retard_jours": 3,
        "du": true,
        "comment": null
      },
      {
        "type": "rempotage",
        "type_label": "Rempoter",
        "intervalle_jours": 548,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "18 mois"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2028-03-01",
        "dans_jours": 548,
        "retard_jours": 0,
        "du": false,
        "comment": null
      }
    ],
    "journal": [
      {
        "id": 1011,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-27",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1010,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-08-23",
        "note": null,
        "symptomes": [],
        "mesures": {
          "hauteur_cm": 21,
          "feuilles": 12
        },
        "photos": []
      },
      {
        "id": 1009,
        "type": "nettoyage",
        "type_label": "Nettoyer les feuilles",
        "date": "2026-07-29",
        "note": "Poussiere sur les feuilles, chiffon humide.",
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1008,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-06-29",
        "note": "Trois rejets a la base, a separer un jour.",
        "symptomes": [
          "nouvelles-pousses"
        ],
        "mesures": {
          "hauteur_cm": 18,
          "feuilles": 9
        },
        "photos": []
      }
    ]
  },
  {
    "id": 4,
    "cle": "croton",
    "nom": "Croton",
    "espece": "Codiaeum variegatum",
    "nom_fr": "Croton",
    "piece": "Cuisine",
    "emplacement": "Rebord de fenêtre",
    "emplacement_lumiere": "Forte (soleil direct)",
    "photo": null,
    "portrait": "exemples/croton.webp",
    "portrait_carte": "exemples/croton.carte.webp",
    "pot": "Ceramique vernissee 14 cm",
    "lumiere_badge": "☀️☀️ Lumière très vive · 🚫 ombre",
    "lumiere_texte": "La fenêtre la plus lumineuse du logement, et le plus près possible de la vitre. Accepte quelques heures de soleil direct par jour, ce qui est même ce qui garantit ses couleurs. Trop sombre, il verdit entièrement puis perd ses feuilles — un croton vert est un croton mal placé.",
    "arrosage_comment": "Environ 300 ml. Maintenir le substrat légèrement humide en permanence sans pour autant le détremper. Arroser dès que le premier centimètre de terre devient sec sous le doigt. Évacuer rapidement l'eau accumulée sous le pot après chaque arrosage. Un laisser-sécher trop prononcé provoque le flétrissement et la chute des feuilles du bas.",
    "toxique_animaux": true,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 5,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "6 j"
          },
          {
            "libelle": "pot 14 cm",
            "valeur": "×0,86"
          },
          {
            "libelle": "ceramique vernissee",
            "valeur": "×1,05"
          },
          {
            "libelle": "forte lumiere",
            "valeur": "×0,85"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-28",
        "etat": "ok",
        "oublie_le": "2026-09-05",
        "jours_depuis": 3,
        "due_le": "2026-09-02",
        "dans_jours": 2,
        "retard_jours": 0,
        "du": false,
        "comment": "Environ 300 ml. Maintenir le substrat légèrement humide en permanence sans pour autant le détremper. Arroser dès que le premier centimètre de terre devient sec sous le doigt. Évacuer rapidement l'eau accumulée sous le pot après chaque arrosage. Un laisser-sécher trop prononcé provoque le flétrissement et la chute des feuilles du bas."
      },
      {
        "type": "fertilisation",
        "type_label": "Fertiliser",
        "intervalle_jours": 21,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "21 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-21",
        "dans_jours": 21,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rotation",
        "type_label": "Tourner",
        "intervalle_jours": 14,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "14 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-14",
        "dans_jours": 14,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "nettoyage",
        "type_label": "Nettoyer les feuilles",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-30",
        "dans_jours": 30,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rempotage",
        "type_label": "Rempoter",
        "intervalle_jours": 731,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "24 mois"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2028-08-31",
        "dans_jours": 731,
        "retard_jours": 0,
        "du": false,
        "comment": null
      }
    ],
    "journal": [
      {
        "id": 1013,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-28",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1012,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-08-01",
        "note": "Une feuille du bas a seche.",
        "symptomes": [
          "feuilles-seches"
        ],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 5,
    "cle": "pachira-gris",
    "nom": "Pachira (pot gris et blanc)",
    "espece": "Pachira aquatica",
    "nom_fr": "Pachira (arbre à argent)",
    "piece": "Chambre",
    "emplacement": "Commode",
    "emplacement_lumiere": "Vive indirecte",
    "photo": null,
    "portrait": "exemples/pachira-gris.webp",
    "portrait_carte": "exemples/pachira-gris.carte.webp",
    "pot": "Ceramique vernissee 18 cm",
    "lumiere_badge": "☀️☀️ Vive indirecte",
    "lumiere_texte": "Lumière vive indirecte. Elle tolère un peu de soleil direct doux, du matin ou de fin de journée, mais pas le plein soleil de midi. En faible lumière elle s'étiole et perd ses feuilles du bas.",
    "arrosage_comment": "Environ 650 ml. Laisser sécher la moitié supérieure du pot. Son tronc stocke de l'eau : le sur-arrosage est de loin la première cause de mort — feuilles jaunes qui tombent, base du tronc qui ramollit. Vider impérativement le cache-pot après arrosage, l'eau qui stagne dessous ne se voit pas.",
    "toxique_animaux": false,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 12,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "12 j"
          },
          {
            "libelle": "ceramique vernissee",
            "valeur": "×1,05"
          },
          {
            "libelle": "lumiere vive",
            "valeur": "×0,95"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-26",
        "etat": "ok",
        "oublie_le": "2026-09-13",
        "jours_depuis": 5,
        "due_le": "2026-09-07",
        "dans_jours": 7,
        "retard_jours": 0,
        "du": false,
        "comment": "Environ 650 ml. Laisser sécher la moitié supérieure du pot. Son tronc stocke de l'eau : le sur-arrosage est de loin la première cause de mort — feuilles jaunes qui tombent, base du tronc qui ramollit. Vider impérativement le cache-pot après arrosage, l'eau qui stagne dessous ne se voit pas."
      },
      {
        "type": "fertilisation",
        "type_label": "Fertiliser",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-30",
        "dans_jours": 30,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rotation",
        "type_label": "Tourner",
        "intervalle_jours": 14,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "14 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-14",
        "dans_jours": 14,
        "retard_jours": 0,
        "du": false,
        "comment": "À tourner : sans ça elle se penche franchement vers la fenêtre."
      },
      {
        "type": "nettoyage",
        "type_label": "Nettoyer les feuilles",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-30",
        "dans_jours": 30,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rempotage",
        "type_label": "Rempoter",
        "intervalle_jours": 731,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "24 mois"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2028-08-31",
        "dans_jours": 731,
        "retard_jours": 0,
        "du": false,
        "comment": null
      }
    ],
    "journal": [
      {
        "id": 1014,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-26",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 6,
    "cle": "zz-plant",
    "nom": "ZZ plant",
    "espece": "Zamioculcas zamiifolia",
    "nom_fr": "ZZ (plante ZZ)",
    "piece": "Chambre",
    "emplacement": "Commode",
    "emplacement_lumiere": "Vive indirecte",
    "photo": null,
    "portrait": "exemples/zz-plant.webp",
    "portrait_carte": "exemples/zz-plant.carte.webp",
    "pot": "Ceramique vernissee 11 cm",
    "lumiere_badge": "🌘 Tout accepte, même l'ombre · 🚫 plein soleil direct",
    "lumiere_texte": "Indifférent : de la lumière vive indirecte à l'ombre franche. Évite seulement le plein soleil direct.",
    "arrosage_comment": "Environ 100 ml. Sécher complètement entre deux arrosages. Ses rhizomes stockent l'eau : l'oubli ne lui fait rien, l'excès le tue.",
    "toxique_animaux": true,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 16,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "21 j"
          },
          {
            "libelle": "pot 11 cm",
            "valeur": "×0,75"
          },
          {
            "libelle": "ceramique vernissee",
            "valeur": "×1,05"
          },
          {
            "libelle": "lumiere vive",
            "valeur": "×0,95"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-19",
        "etat": "ok",
        "oublie_le": "2026-09-12",
        "jours_depuis": 12,
        "due_le": "2026-09-04",
        "dans_jours": 4,
        "retard_jours": 0,
        "du": false,
        "comment": "Environ 100 ml. Sécher complètement entre deux arrosages. Ses rhizomes stockent l'eau : l'oubli ne lui fait rien, l'excès le tue."
      },
      {
        "type": "fertilisation",
        "type_label": "Fertiliser",
        "intervalle_jours": 60,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "60 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-10-30",
        "dans_jours": 60,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rotation",
        "type_label": "Tourner",
        "intervalle_jours": 14,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "14 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-14",
        "dans_jours": 14,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rempotage",
        "type_label": "Rempoter",
        "intervalle_jours": 1096,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "36 mois"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2029-08-31",
        "dans_jours": 1096,
        "retard_jours": 0,
        "du": false,
        "comment": null
      }
    ],
    "journal": [
      {
        "id": 1016,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-19",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1015,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-07-17",
        "note": "Un mois sans rien, elle va tres bien.",
        "symptomes": [],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 7,
    "cle": "fougere-crispy-wave",
    "nom": "Fougère Crispy Wave",
    "espece": "Asplenium nidus",
    "nom_fr": "Fougère nid d'oiseau",
    "piece": "Salle de bain",
    "emplacement": "Étagère du haut",
    "emplacement_lumiere": "Faible",
    "photo": null,
    "portrait": "exemples/fougere-crispy-wave.webp",
    "portrait_carte": "exemples/fougere-crispy-wave.carte.webp",
    "pot": "Ceramique vernissee 13 cm",
    "lumiere_badge": "☀️ Moyenne · 🌘 faible tolérée · 🚫 soleil direct",
    "lumiere_texte": "Lumière moyenne indirecte. Elle vit sous la canopée dans la nature : le soleil direct brûle ses frondes en quelques jours. Elle supporte bien un coin sombre.",
    "arrosage_comment": "Environ 300 ml. Arroser le terreau AUTOUR de la rosette, jamais dans le cœur : l'eau y stagne et fait pourrir la couronne, ce dont la plante ne se remet pas. Garder légèrement humide, ne jamais laisser sécher complètement.",
    "toxique_animaux": false,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 6,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "6 j"
          },
          {
            "libelle": "pot 13 cm",
            "valeur": "×0,82"
          },
          {
            "libelle": "ceramique vernissee",
            "valeur": "×1,05"
          },
          {
            "libelle": "faible lumiere",
            "valeur": "×1,25"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-26",
        "etat": "ok",
        "oublie_le": "2026-09-04",
        "jours_depuis": 5,
        "due_le": "2026-09-01",
        "dans_jours": 1,
        "retard_jours": 0,
        "du": false,
        "comment": "Environ 300 ml. Arroser le terreau AUTOUR de la rosette, jamais dans le cœur : l'eau y stagne et fait pourrir la couronne, ce dont la plante ne se remet pas. Garder légèrement humide, ne jamais laisser sécher complètement."
      },
      {
        "type": "fertilisation",
        "type_label": "Fertiliser",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-30",
        "dans_jours": 30,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "rotation",
        "type_label": "Tourner",
        "intervalle_jours": 14,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "14 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-14",
        "dans_jours": 14,
        "retard_jours": 0,
        "du": false,
        "comment": null
      },
      {
        "type": "nettoyage",
        "type_label": "Nettoyer les feuilles",
        "intervalle_jours": 30,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "30 j"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2026-09-30",
        "dans_jours": 30,
        "retard_jours": 0,
        "du": false,
        "comment": "Chiffon humide sur les frondes, dans le sens de la nervure."
      },
      {
        "type": "rempotage",
        "type_label": "Rempoter",
        "intervalle_jours": 731,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "24 mois"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2028-08-31",
        "dans_jours": 731,
        "retard_jours": 0,
        "du": false,
        "comment": null
      }
    ],
    "journal": [
      {
        "id": 1018,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-26",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1017,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-08-16",
        "note": "Une fronde jaunit au centre.",
        "symptomes": [
          "feuilles-jaunes"
        ],
        "mesures": null,
        "photos": []
      }
    ]
  }
];
export const PLANTES = JSON.parse(JSON.stringify(FIGEES),
  (_, v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? glisse(v) : v));
