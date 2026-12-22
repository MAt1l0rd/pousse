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
export const PIECES = ["Salon", "Cuisine", "Chambre", "Bureau", "Salle de bain"];
const FIGEES = [
  {
    "id": 1,
    "cle": "monstera-adansonii",
    "nom": "Monstera adansonii",
    "espece": "Monstera adansonii",
    "nom_fr": "Monstera adansonii",
    "piece": "Salon",
    "emplacement": "Table basse",
    "emplacement_lumiere": "Forte (soleil direct)",
    "photo": null,
    "pot": "Plastique 14 cm",
    "lumiere_badge": "☀️☀️ Vive indirecte · 🚫 soleil de midi",
    "lumiere_texte": "Lumière vive indirecte : à 1-2 m d'une fenêtre sud, ou juste à côté d'une fenêtre est ou ouest. Le soleil direct de midi brûle ses feuilles fines, plus vite que sur une deliciosa.",
    "arrosage_comment": "Environ 350 ml. Laisser sécher les 2-3 premiers cm. Elle sèche nettement plus vite que la Monstera deliciosa : feuilles plus fines, pot plus petit. Arroser par le haut jusqu'à écoulement, puis vider la soucoupe. Feuilles molles et pendantes = elle a soif ; feuilles jaunes du bas = trop d'eau.",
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
            "valeur": "7 j"
          },
          {
            "libelle": "pot 14 cm",
            "valeur": "×0,86"
          },
          {
            "libelle": "forte lumiere",
            "valeur": "×0,85"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-25",
        "etat": "a_verifier",
        "oublie_le": "2026-09-02",
        "jours_depuis": 6,
        "due_le": "2026-08-30",
        "dans_jours": 0,
        "retard_jours": 1,
        "du": true,
        "comment": "Environ 350 ml. Laisser sécher les 2-3 premiers cm. Elle sèche nettement plus vite que la Monstera deliciosa : feuilles plus fines, pot plus petit. Arroser par le haut jusqu'à écoulement, puis vider la soucoupe. Feuilles molles et pendantes = elle a soif ; feuilles jaunes du bas = trop d'eau."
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
        "intervalle_jours": 548,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "18 mois"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-05-05",
        "due_le": "2027-11-04",
        "dans_jours": 430,
        "retard_jours": 0,
        "du": false,
        "comment": "Croissance rapide. Un tuteur ou un support à grimper fait grossir les feuilles."
      }
    ],
    "journal": [
      {
        "id": 1005,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-25",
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
          "hauteur_cm": 38,
          "feuilles": 12
        },
        "photos": []
      },
      {
        "id": 1003,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-07-22",
        "note": "Premiere fenestration sur la feuille du haut.",
        "symptomes": [
          "nouvelles-pousses"
        ],
        "mesures": {
          "hauteur_cm": 34,
          "feuilles": 11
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
          "hauteur_cm": 29,
          "feuilles": 9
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
          "hauteur_cm": 24,
          "feuilles": 7
        },
        "photos": []
      },
      {
        "id": 1000,
        "type": "rempotage",
        "type_label": "Rempoter",
        "date": "2026-05-05",
        "note": "Passee en 10 cm, terreau + perlite.",
        "symptomes": [],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 2,
    "cle": "plante-araignee",
    "nom": "Plante araignée",
    "espece": "Chlorophytum comosum",
    "nom_fr": "Plante araignée",
    "piece": "Salon",
    "emplacement": "Table basse",
    "emplacement_lumiere": "Forte (soleil direct)",
    "photo": null,
    "pot": "Ceramique vernissee 12 cm",
    "lumiere_badge": "☀️☀️ Vive indirecte à moyenne",
    "lumiere_texte": "Lumière vive indirecte à moyenne. Tolérante. Le soleil direct pâle ses rayures.",
    "arrosage_comment": "Environ 200 ml. Laisser sécher les 2-3 premiers cm. Bouts de feuilles bruns = calcaire ou fluor : passer à l'eau filtrée.",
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
            "valeur": "8 j"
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
        "dernier_le": "2026-08-24",
        "etat": "a_verifier",
        "oublie_le": "2026-09-02",
        "jours_depuis": 7,
        "due_le": "2026-08-30",
        "dans_jours": 0,
        "retard_jours": 1,
        "du": true,
        "comment": "Environ 200 ml. Laisser sécher les 2-3 premiers cm. Bouts de feuilles bruns = calcaire ou fluor : passer à l'eau filtrée."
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
        "dernier_le": "2026-08-06",
        "due_le": "2026-09-03",
        "dans_jours": 3,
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
        "comment": "Racines charnues qui remplissent vite le pot."
      }
    ],
    "journal": [
      {
        "id": 1018,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-24",
        "note": "Pointes brunes, l'eau du robinet peut-etre.",
        "symptomes": [
          "feuilles-seches"
        ],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1017,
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
    "cle": "cactus-raquette",
    "nom": "Cactus raquette",
    "espece": "Cactaceae spp.",
    "nom_fr": "Cactus",
    "piece": "Cuisine",
    "emplacement": "Rebord de fenêtre",
    "emplacement_lumiere": "Forte (soleil direct)",
    "photo": null,
    "pot": "Terre cuite 9 cm",
    "lumiere_badge": "☀️☀️☀️ Plein soleil direct",
    "lumiere_texte": "Plein soleil direct, fenêtre sud. Tout le reste est un compromis.",
    "arrosage_comment": "Environ 50 ml. En hiver, quasiment rien : un cactus au repos, arrosé, pourrit. Reprendre progressivement en mars.",
    "toxique_animaux": false,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 14,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "24 j"
          },
          {
            "libelle": "pot 9 cm",
            "valeur": "×0,75"
          },
          {
            "libelle": "terre cuite",
            "valeur": "×0,8"
          },
          {
            "libelle": "forte lumiere",
            "valeur": "×0,85"
          },
          {
            "libelle": "plancher espece",
            "valeur": "14 j"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-11",
        "etat": "a_verifier",
        "oublie_le": "2026-09-01",
        "jours_depuis": 20,
        "due_le": "2026-08-25",
        "dans_jours": 0,
        "retard_jours": 6,
        "du": true,
        "comment": "Environ 50 ml. En hiver, quasiment rien : un cactus au repos, arrosé, pourrit. Reprendre progressivement en mars."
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
        "type": "rempotage",
        "type_label": "Rempoter",
        "intervalle_jours": 1461,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "48 mois"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2030-08-31",
        "dans_jours": 1461,
        "retard_jours": 0,
        "du": false,
        "comment": null
      }
    ],
    "journal": [
      {
        "id": 1019,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-11",
        "note": "Un fond de verre, pas plus.",
        "symptomes": [],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 4,
    "cle": "pilea",
    "nom": "Pilea",
    "espece": "Pilea peperomioides",
    "nom_fr": "Pilea (plante à monnaie chinoise)",
    "piece": "Cuisine",
    "emplacement": "Rebord de fenêtre",
    "emplacement_lumiere": "Forte (soleil direct)",
    "photo": null,
    "pot": "Terre cuite 12 cm",
    "lumiere_badge": "☀️☀️ Vive indirecte · 🚫 soleil de midi",
    "lumiere_texte": "Lumière vive indirecte. Pas de soleil direct de midi.",
    "arrosage_comment": "Environ 200 ml. Laisser sécher les 2-3 premiers cm. Feuilles qui tombent = souvent trop d'eau, pas trop peu.",
    "toxique_animaux": false,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 5,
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
            "libelle": "terre cuite",
            "valeur": "×0,8"
          },
          {
            "libelle": "forte lumiere",
            "valeur": "×0,85"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-27",
        "etat": "ok",
        "oublie_le": "2026-09-04",
        "jours_depuis": 4,
        "due_le": "2026-09-01",
        "dans_jours": 1,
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
        "id": 1012,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-27",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1011,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-08-23",
        "note": null,
        "symptomes": [],
        "mesures": {
          "hauteur_cm": 21,
          "feuilles": 17
        },
        "photos": []
      },
      {
        "id": 1010,
        "type": "nettoyage",
        "type_label": "Nettoyer les feuilles",
        "date": "2026-07-29",
        "note": "Poussiere sur les feuilles, chiffon humide.",
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1009,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-06-29",
        "note": "Trois rejets a la base, a separer un jour.",
        "symptomes": [
          "nouvelles-pousses"
        ],
        "mesures": {
          "hauteur_cm": 18,
          "feuilles": 14
        },
        "photos": []
      }
    ]
  },
  {
    "id": 5,
    "cle": "cactus-de-noel",
    "nom": "Cactus de Noël",
    "espece": "Schlumbergera spp.",
    "nom_fr": "Cactus de Noël",
    "piece": "Chambre",
    "emplacement": "Commode",
    "emplacement_lumiere": "Vive indirecte",
    "photo": null,
    "pot": "Plastique 11 cm",
    "lumiere_badge": "☀️☀️ Vive indirecte · 🚫 soleil brûlant",
    "lumiere_texte": "Lumière vive indirecte, jamais de soleil direct brûlant qui rougit et marque ses segments. Pour qu'il fleurisse, il lui faut à l'automne des nuits longues (12 h d'obscurité) et fraîches — donc pas dans une pièce éclairée le soir.",
    "arrosage_comment": "Environ 150 ml. Ce n'est PAS un cactus du désert, malgré son nom : il vient de la forêt tropicale brésilienne, où il pousse sur les arbres. Le traiter comme un cactus le tue. Laisser sécher le premier tiers du pot seulement, jamais la sécheresse totale. Segments fripés ou mous = il a soif.",
    "toxique_animaux": false,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 7,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "10 j"
          },
          {
            "libelle": "pot 11 cm",
            "valeur": "×0,75"
          },
          {
            "libelle": "lumiere vive",
            "valeur": "×0,95"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-22",
        "etat": "a_verifier",
        "oublie_le": "2026-09-02",
        "jours_depuis": 9,
        "due_le": "2026-08-29",
        "dans_jours": 0,
        "retard_jours": 2,
        "du": true,
        "comment": "Environ 150 ml. Ce n'est PAS un cactus du désert, malgré son nom : il vient de la forêt tropicale brésilienne, où il pousse sur les arbres. Le traiter comme un cactus le tue. Laisser sécher le premier tiers du pot seulement, jamais la sécheresse totale. Segments fripés ou mous = il a soif."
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
        "comment": "Il fleurit mieux à l'étroit. Jamais pendant la floraison."
      }
    ],
    "journal": [
      {
        "id": 1016,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-22",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1015,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-08-01",
        "note": "Bouts de segments un peu rouges — trop de soleil ?",
        "symptomes": [
          "taches"
        ],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 6,
    "cle": "fittonia",
    "nom": "Fittonia rouge",
    "espece": "Fittonia albivenis",
    "nom_fr": "Fittonia (plante mosaïque)",
    "piece": "Bureau",
    "emplacement": "Étagère",
    "emplacement_lumiere": "Moyenne",
    "photo": null,
    "pot": "Plastique 9 cm",
    "lumiere_badge": "☀️ Moyenne à vive · 🚫 soleil direct",
    "lumiere_texte": "Lumière moyenne à vive indirecte, JAMAIS de soleil direct : il grille les feuilles et fait pâlir les nervures qui font tout son intérêt. Un coin de pièce clair, en retrait de la fenêtre, lui va mieux qu'un rebord.",
    "arrosage_comment": "Environ 100 ml. Substrat toujours légèrement humide, jamais sec. C'est la plus assoiffée de la maison. Elle s'effondre d'un bloc quand elle a soif et se relève en deux heures — c'est spectaculaire, mais chaque épisode l'abîme : s'en servir comme signal d'alarme, pas comme méthode. Elle aime l'air humide, donc mal le chauffage en hiver.",
    "toxique_animaux": false,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 3,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "4 j"
          },
          {
            "libelle": "pot 9 cm",
            "valeur": "×0,75"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-22",
        "etat": "oublie",
        "oublie_le": "2026-08-27",
        "jours_depuis": 9,
        "due_le": "2026-08-25",
        "dans_jours": 0,
        "retard_jours": 6,
        "du": true,
        "comment": "Environ 100 ml. Substrat toujours légèrement humide, jamais sec. C'est la plus assoiffée de la maison. Elle s'effondre d'un bloc quand elle a soif et se relève en deux heures — c'est spectaculaire, mais chaque épisode l'abîme : s'en servir comme signal d'alarme, pas comme méthode. Elle aime l'air humide, donc mal le chauffage en hiver."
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
        "id": 1008,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-22",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1007,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-10",
        "note": "Retombee molle avant que j'y pense.",
        "symptomes": [
          "feuilles-seches"
        ],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1006,
        "type": "observation",
        "type_label": "Observation",
        "date": "2026-07-28",
        "note": "Elle boude des qu'on oublie un jour.",
        "symptomes": [
          "feuilles-seches"
        ],
        "mesures": null,
        "photos": []
      }
    ]
  },
  {
    "id": 7,
    "cle": "fougere",
    "nom": "Fougère nid d’oiseau",
    "espece": "Asplenium nidus",
    "nom_fr": "Fougère nid d'oiseau",
    "piece": "Salle de bain",
    "emplacement": "Étagère du haut",
    "emplacement_lumiere": "Faible",
    "photo": null,
    "pot": "Plastique 13 cm",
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
        "id": 1021,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-26",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1020,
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
  },
  {
    "id": 8,
    "cle": "sansevieria",
    "nom": "Langue de belle-mère",
    "espece": "Dracaena trifasciata",
    "nom_fr": "Sansevieria (langue de belle-mère)",
    "piece": "Salle de bain",
    "emplacement": "Étagère du haut",
    "emplacement_lumiere": "Faible",
    "photo": null,
    "pot": "Ceramique vernissee 15 cm",
    "lumiere_badge": "🌘 Tout accepte, même l'ombre",
    "lumiere_texte": "Tout accepte, de la fenêtre sud au couloir sombre. Pousse plus vite en lumière vive, survit très bien en faible lumière. Le meilleur choix pour un coin sans fenêtre.",
    "arrosage_comment": "Environ 300 ml. Le pot doit être COMPLÈTEMENT sec, de haut en bas, avant d'arroser. En cas de doute, attendre une semaine de plus. Ne jamais verser au centre de la rosette : l'eau y stagne et fait pourrir la base. C'est la plante qu'on tue le plus souvent par excès de zèle.",
    "toxique_animaux": true,
    "notes": null,
    "soins": [
      {
        "type": "arrosage",
        "type_label": "Arroser",
        "intervalle_jours": 25,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "21 j"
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
            "libelle": "faible lumiere",
            "valeur": "×1,25"
          }
        ],
        "source": "estime",
        "dernier_le": "2026-08-19",
        "etat": "ok",
        "oublie_le": "2026-09-26",
        "jours_depuis": 12,
        "due_le": "2026-09-13",
        "dans_jours": 13,
        "retard_jours": 0,
        "du": false,
        "comment": "Environ 300 ml. Le pot doit être COMPLÈTEMENT sec, de haut en bas, avant d'arroser. En cas de doute, attendre une semaine de plus. Ne jamais verser au centre de la rosette : l'eau y stagne et fait pourrir la base. C'est la plante qu'on tue le plus souvent par excès de zèle."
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
        "intervalle_jours": 1461,
        "calcul": [
          {
            "libelle": "base espece",
            "valeur": "48 mois"
          }
        ],
        "source": "estime",
        "dernier_le": null,
        "due_le": "2030-08-31",
        "dans_jours": 1461,
        "retard_jours": 0,
        "du": false,
        "comment": "Très rare. Elle aime être à l'étroit."
      }
    ],
    "journal": [
      {
        "id": 1014,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-08-19",
        "note": null,
        "symptomes": [],
        "mesures": null,
        "photos": []
      },
      {
        "id": 1013,
        "type": "arrosage",
        "type_label": "Arroser",
        "date": "2026-07-17",
        "note": "Un mois et demi sans rien, elle va tres bien.",
        "symptomes": [],
        "mesures": null,
        "photos": []
      }
    ]
  }
];
export const PLANTES = JSON.parse(JSON.stringify(FIGEES),
  (_, v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? glisse(v) : v));
