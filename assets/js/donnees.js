/* =====================================================================
   Vaelmyr Online : contenu du site à mettre à jour à chaque version
   ---------------------------------------------------------------------
   1. Change « version » et « date ».
   2. Mets les liens de téléchargement (url), la taille et l'empreinte SHA-256
      donnée par construire-installateur.bat. Un lien vide affiche « Bientôt disponible ».
   3. Ajoute la nouvelle note de version EN HAUT de la liste « notes ».
   ===================================================================== */
window.VAELMYR_DONNEES = {
  version: "0.8.0",
  canal: "Alpha",
  date: "2026-12-25",

  telechargements: {
    windows: {
      fichier: "Vaelmyr-Online-Installation.exe",
      url: "https://github.com/Vaelmyr-Online/vaelmyr-online.github.io/releases/download/launcher-1.2.0/Vaelmyr-Online-Installation.exe",
      taille: "1 Mo, puis environ 590 Mo pour le jeu",
      sha256: "eb2922ddb8965fe8ae41d347319933491d45ac86415b5d84b86cc6d2fbad2e04"
    },
    windowsPortable: {
      url: ""
    },
    android: {
      // APK Release signée (com.vaelos.vaelmyr), Android 7 ou plus, 64 bits (arm64)
      fichier: "Vaelmyr-Online-0.7.0-test-2.apk",
      url: "https://github.com/Vaelmyr-Online/vaelmyr-online.github.io/releases/download/android-0.7.0/Vaelmyr-Online-0.7.0-test-2.apk",
      taille: "546 Mo",
      sha256: "461239d4f6c550fb45418d5a9f3eaa1a0466fbe43ca0fd575e2777753444951f"
    },
    iphone: {
      // lien public TestFlight (https://testflight.apple.com/join/...) quand la bêta sera prête
      url: ""
    }
  },

  // « aVenir: true » : nouveautés prêtes dans le jeu mais pas encore publiées. À la sortie, enlève cette ligne
  // et mets le vrai numéro de version.
  notes: [
    {
      "version": "0.8.0",
      "date": "2026-12-25",
      "titre": "Les six continents",
      "resume": "Un monde coupé par la mer, une ville pour chaque faction, ton propre bateau à piloter, des donjons à étages et un nouveau début. Tout le monde doit passer à la 0.8.0 pour jouer en ligne.",
      "image": "assets/img/avenir/flotte.webp",
      "lien": "monde.html",
      "sections": [
        {
          "titre": "Monde",
          "points": [
            "Six continents et 346 zones, chacun avec ses rangs du T1 au T12.",
            "Six villes de faction, avec leur port, leur banque, leur marché, leurs artisans et leur donjon.",
            "La tour de l'Ombre a disparu : chaque donjon s'ouvre dans la ville de sa faction.",
            "Le grand port de Vaelmyr, avec son phare, et une nouvelle carte du monde.",
            "Des habitants se promènent dans Vaelmyr.",
            "La neige quitte Vaelmyr le 6 janvier et revient le 1er décembre."
          ]
        },
        {
          "titre": "Mer et bateaux",
          "points": [
            "Ton propre bateau, à piloter d'un port à l'autre et à faire grandir sur douze rangs.",
            "Tu peux te promener sur le pont, ranger des objets dans les coffres et voir le bateau des autres joueurs.",
            "Un passeur t'emmène aussi vers les îles et les villes."
          ]
        },
        {
          "titre": "Nouveaux joueurs",
          "points": [
            "Une ouverture en pleine tempête, racontée en sous-titres, puis un réveil sur la plage.",
            "Les quêtes de la ville se prennent dans l'ordre que tu veux, dès le niveau 1.",
            "Une île d'entraînement avec six leçons adaptées à ta classe.",
            "Le didacticiel est obligatoire pour ton premier personnage."
          ]
        },
        {
          "titre": "Combats et équipement",
          "points": [
            "Les six donjons sont refaits avec des escaliers, des terrasses et des ponts.",
            "Les monstres sont plus coriaces, et l'équipement donne aussi de la défense et de la mana.",
            "Quatre niveaux d'enchantement pour les armes et les armures.",
            "L'équipement et les gemmes s'usent, et Edda les répare contre des pièces d'argent. Rien n'est jamais détruit.",
            "Huit nouveaux plats de poisson, du T4 au T12.",
            "Deux nouvelles poussières, de terre et de tempête, avec leurs gemmes.",
            "Le Rang de Pouvoir (RP) est recalculé pour tout le monde. Tes niveaux et tes objets ne changent pas."
          ]
        },
        {
          "titre": "Confort",
          "points": [
            "La forge, le sac et les autres fenêtres s'ouvrent plus vite."
          ]
        }
      ]
    },
    {
      "version": "0.7.1",
      "date": "2026-12-24",
      "titre": "La forge ne rame plus",
      "resume": "Une petite mise à jour pour les joueurs sur PC : la forge et le sac s'ouvrent plus vite, et le jeu reste fluide quand ils sont ouverts.",
      "sections": [
        {
          "titre": "Corrections",
          "points": [
            "La fenêtre de la forge et des autres ateliers ne fait plus ralentir le jeu.",
            "Le sac s'ouvre plus vite et ses icônes s'affichent sans à-coup.",
            "Tu peux toujours jouer avec des amis restés en 0.7.0, sur PC ou sur Android."
          ]
        }
      ]
    },
    {
      "version": "0.7.0",
      "date": "2026-12-23",
      "titre": "Les six factions",
      "resume": "Une ville refaite sur plusieurs niveaux, six factions à rejoindre, des combats plus souples, de nouveaux effets de sorts et le passe KRAMPUS.",
      "sections": [
        {
          "titre": "Factions et passe",
          "points": [
            "Rejoins l'une des six factions avec la touche U : missions du jour, huit rangs, capes et récompenses.",
            "Le passe KRAMPUS a 30 paliers et sa rangée de récompenses gratuites est ouverte à tous. La rangée payante arrivera plus tard."
          ]
        },
        {
          "titre": "Combats",
          "points": [
            "Le héros glisse, sprinte et continue de courir pendant ses coups.",
            "Une touche pressée un peu trop tôt est gardée et part dès que possible.",
            "Des hordes de monstres t'attendent dans les donjons.",
            "Les sorts des 54 armes ont de nouveaux effets."
          ]
        },
        {
          "titre": "Monde",
          "points": [
            "La ville est refaite avec du relief : cinq niveaux, des escaliers, des ponts et un port.",
            "La carte du monde est nouvelle, et elle trace le chemin jusqu'à l'endroit choisi.",
            "La neige couvre tout l'écran."
          ]
        },
        {
          "titre": "Confort",
          "points": [
            "Cinq niveaux de qualité, de Faible à Epic, et un jeu plus fluide quand il y a beaucoup de monstres.",
            "Le menu des paramètres et plusieurs fenêtres sont refaits.",
            "Sur un clavier AZERTY, la monture passe sur la touche Q.",
            "Pour jouer à deux, il faut la même version du jeu."
          ]
        }
      ]
    },
    {
      version: "0.6.0",
      date: "2026-12-22",
      titre: "Le grand hiver",
      image: "assets/img/jeu/equipe.webp",
      resume: "Six héros refaits, 54 armes avec leurs propres compétences, des donjons tirés au hasard, douze rangs et une île à bâtir.",
      sections: [
        { titre: "Héros et armes", points: [
          "Les six héros ont de nouveaux modèles et de nouveaux mouvements.",
          "Toutes les armes et tous les boucliers sont remplacés : 54 armes dans six éléments, chacune avec son passif, son attaque et ses compétences.",
          "La fabrication monte maintenant du T1 au T12.",
          "Le Rang de Pouvoir (RP) mesure la force de ton équipement, de tes gemmes et de ton niveau."
        ]},
        { titre: "En ligne", points: [
          "Tes personnages, ton sac et ton coffre de banque sont gardés en ligne : tu les retrouves sur le site et sur un autre appareil.",
          "L'hôtel des ventes est ouvert entre joueurs, dans le jeu et sur le site. Les annonces de marchands ont disparu.",
          "Échange de l'or : achète ou vends de l'or contre de l'argent du jeu, au prix fixé par les joueurs.",
          "Classement des héros par Rang de Pouvoir.",
          "Chaque donjon terminé donne de l'or, jusqu'à 150 par jour."
        ]},
        { titre: "Donjons", points: [
          "La Tour de l'Ombre passe à six donjons, avec les Racines de Gorrm et le Bastion de Voltarax.",
          "Chaque donjon est tiré au hasard et compte un à trois boss.",
          "Les attaques spéciales se dessinent au sol avant de frapper.",
          "Les coffres ont quatre raretés et restent scellés tant que leurs gardes sont debout."
        ]},
        { titre: "Monde", points: [
          "La ville est entièrement refaite, sous la neige.",
          "Le monde compte 220 zones, avec des rivières reliées entre elles, des animaux, des camps et des ruines.",
          "L'île personnelle passe à 24 emplacements, avec des maisons du T1 au T12 où tu peux entrer.",
          "Un nouveau cheval remplace toutes les anciennes montures, en quatre rangs.",
          "La pêche se joue vraiment : lancer, ferrer, puis ramener le poisson."
        ]},
        { titre: "Saison et confort", points: [
          "Le Passe de Noël ouvre avec 100 paliers de récompenses d'apparence, jusqu'au 22 mars 2027.",
          "Les gemmes deviennent des objets du sac.",
          "L'interface, les cartes et tous les sons sont refaits."
        ]}
      ]
    },
    {
      version: "0.5.0",
      date: "2026-12-17",
      titre: "L'Arsenal",
      resume: "Armes et armures de classe du T1 au T6, services VIP, score de puissance et une ville plus grande.",
      sections: [
        { titre: "Nouveautés", points: [
          "Le jeu s'appelle maintenant Vaelmyr Online, avec un nouveau logo.",
          "Chaque arme, main gauche et armure de classe se fabrique dès le T1 et devient plus forte à chaque tier, jusqu'au T6.",
          "Trois familles d'armures : tissu pour le mage et le prêtre, cuir pour l'assassin, l'archer et le berserker, fer pour le gardien.",
          "Services VIP : hôtel des ventes accessible partout, artisan appelé à tes côtés, retour en ville.",
          "Fiche de personnage avec score de puissance, rang et graphique de tes forces.",
          "Bocaux de poussière en quatre tailles : 100, 1 000, 10 000 et 100 000."
        ]},
        { titre: "Améliorations", points: [
          "La ville est plus grande, avec des parvis pavés devant chaque atelier.",
          "Quatre camps de monstres par zone et plus de vie : oiseaux, feuilles qui tombent, flocons.",
          "Sans arme, seul le clic droit est disponible : les compétences demandent une arme équipée."
        ]}
      ]
    },
    {
      version: "0.4.0",
      date: "2026-12-17",
      titre: "Forge et banque commune",
      resume: "Une banque partagée par tous tes personnages, les minerais et les lingots, un artisan par métier.",
      sections: [
        { titre: "Nouveautés", points: [
          "La banque est commune à tous les personnages de ton compte, avec glisser-déposer entre le sac et les coffres.",
          "Nouvelle famille de minerais (cuivre, étain, fer, cobalt, orichalque, astralite), fondus en lingots à la forge.",
          "Bocaux de poussière élémentaire, échangeables entre joueurs.",
          "Un nouveau sapin de Noël au cœur de la ville."
        ]},
        { titre: "Améliorations", points: [
          "Chaque artisan propose ses propres recettes, rangées par catégories avec des filtres.",
          "Nouvelles icônes de compétences.",
          "Le chat peut se replier et se cache quand la banque est ouverte."
        ]}
      ]
    },
    {
      version: "0.3.0",
      date: "2026-12-17",
      titre: "Un monde vivant",
      resume: "Monstres et camps dans chaque région, gemmes revues, premier test du multijoueur et un jeu plus fluide.",
      sections: [
        { titre: "Nouveautés", points: [
          "Camps de monstres dans chaque région : hommes des cavernes, squelettes, chevaliers et leurs variantes.",
          "Premier test du multijoueur : chat, amis, guilde, échanges et duels.",
          "Toutes les gemmes donnent maintenant vie, chances et dégâts critiques, et dégâts."
        ]},
        { titre: "Améliorations", points: [
          "Le jeu est beaucoup plus fluide : la mini-carte et l'interface demandent bien moins de calculs.",
          "Préréglages graphiques : Bas, Moyen, Haut, Ultra et Personnalisé.",
          "Les robes et armures suivent mieux les jambes des personnages."
        ]}
      ]
    },
    {
      version: "0.2.0",
      date: "2026-12-16",
      titre: "La Tour de l'Ombre",
      resume: "Quatre donjons élémentaires et leurs seigneurs, gemmes, montures et ton île personnelle.",
      sections: [
        { titre: "Nouveautés", points: [
          "La Tour de l'Ombre s'élève en ville : Abysses de Nérelle, Cimes de Zéphyrion, Forge d'Ignar et Puits de Vélyth.",
          "Chaque seigneur laisse un coffre, avec une chance d'obtenir une gemme. Les donjons se jouent du tier 1 au tier 12.",
          "Gemmes et poussières élémentaires, à sertir sur ton équipement.",
          "Montures à l'écurie : âne bâté, cheval de trait, loup des neiges et renne de Noël.",
          "Ton île personnelle, avec sa maison et sa ferme.",
          "Calendrier de l'Avent, boutique et prise en charge de la manette."
        ]}
      ]
    },
    {
      version: "0.1.0",
      date: "2026-12-15",
      titre: "Premiers pas",
      resume: "La première version jouable : la ville enneigée, six héros, la récolte et l'artisanat.",
      sections: [
        { titre: "Nouveautés", points: [
          "Création de personnage avec six héros : gardien, prêtre, archer, mage, berserker et assassin.",
          "La ville d'hiver, ses ateliers et ses habitants.",
          "Récolte du bois, de la pierre, des fibres, des cuirs et des poissons dans six régions, du T1 au T6.",
          "Combat avec barre de compétences, globes de vie et de mana, et premières quêtes.",
          "Inventaire, équipement et banque."
        ]}
      ]
    }
  ]
};
