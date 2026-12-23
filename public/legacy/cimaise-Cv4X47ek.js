// src/registre/parametres/cimaise.ts
var e = (e, t, n, r, i, a, o) => `    <li><figure><img src="espace/${e}-640.webp" width="${n}" height="${r}" alt="${i}, par ${a}" data-cimaise-grand="espace/${e}.webp" /><figcaption><h2>${i}</h2><p>${a}, ${t}</p><p>${o}</p></figcaption></figure></li>`, t = (...e) => e.map(([e, t]) => ({
	valeur: e,
	libelle: t
})), n = {
	parametres: [
		{
			cle: "effet",
			type: "selecteur",
			libelle: "Passage",
			groupe: "Mouvement",
			options: t(["glisse", "Glisse"], ["rideau", "Rideau"], ["profondeur", "Profondeur"], ["fondu", "Fondu"]),
			defaut: "glisse",
			attribut: "data-cimaise"
		},
		{
			cle: "sens",
			type: "selecteur",
			libelle: "Sens",
			groupe: "Mouvement",
			options: t(["gauche-droite", "De gauche à droite"], ["droite-gauche", "De droite à gauche"], ["haut-bas", "De haut en bas"], ["bas-haut", "De bas en haut"]),
			defaut: "gauche-droite",
			attribut: "data-cimaise-sens",
			aide: "Où vont les photos quand on avance ; en reculant, elles reviennent."
		},
		{
			cle: "duree",
			type: "curseur",
			libelle: "Durée",
			groupe: "Mouvement",
			min: .2,
			max: 3,
			pas: .1,
			unite: "s",
			defaut: .9,
			attribut: "data-cimaise-duree"
		},
		{
			cle: "flou",
			type: "curseur",
			libelle: "Flou d'arrivée",
			groupe: "Mouvement",
			min: 0,
			max: 40,
			pas: 1,
			unite: "px",
			defaut: 14,
			attribut: "data-cimaise-flou"
		},
		{
			cle: "menu",
			type: "selecteur",
			libelle: "Place",
			groupe: "Vignettes",
			options: t(["gauche", "Gauche"], ["droite", "Droite"], ["haut", "Haut"], ["bas", "Bas"]),
			defaut: "gauche",
			attribut: "data-cimaise-menu"
		},
		{
			cle: "vignette",
			type: "curseur",
			libelle: "Taille",
			groupe: "Vignettes",
			min: 40,
			max: 160,
			pas: 4,
			unite: "px",
			defaut: 56,
			attribut: "data-cimaise-vignette"
		},
		{
			cle: "rangs",
			type: "curseur",
			libelle: "Rangs",
			groupe: "Vignettes",
			min: 1,
			max: 4,
			pas: 1,
			defaut: 1,
			attribut: "data-cimaise-rangs"
		},
		{
			cle: "texte",
			type: "selecteur",
			libelle: "Place",
			groupe: "Description",
			affichage: "segments",
			options: t(["gauche", "Gauche"], ["droite", "Droite"], ["bas", "Bas"]),
			defaut: "droite",
			attribut: "data-cimaise-texte"
		},
		{
			cle: "largeur",
			type: "curseur",
			libelle: "Largeur",
			groupe: "Description",
			min: 200,
			max: 640,
			pas: 10,
			unite: "px",
			defaut: 360,
			attribut: "data-cimaise-largeur",
			si: {
				champ: "texte",
				valeurs: ["gauche", "droite"]
			}
		},
		{
			cle: "cadre",
			type: "selecteur",
			libelle: "Photo",
			groupe: "Scène",
			affichage: "segments",
			options: t(["contenir", "Entière"], ["couvrir", "Plein cadre"]),
			defaut: "contenir",
			attribut: "data-cimaise-cadre"
		},
		{
			cle: "marge",
			type: "curseur",
			libelle: "Marge",
			groupe: "Scène",
			min: 0,
			max: 160,
			pas: 4,
			unite: "px",
			defaut: 0,
			attribut: "data-cimaise-marge"
		}
	],
	demo: {
		racine: "[data-cimaise]",
		fond: "#ffffff",
		consigne: "Choisissez une vignette, glissez la photo ou tournez la molette.",
		html: "<section class=\"demo-cimaise\" data-cimaise=\"glisse\" aria-label=\"Huit peintures\">\n  <ul>\n@@\n  </ul>\n</section>".replace("@@", [
			e("goya-1819", "1819", 469, 640, "Don Juan Antonio Cuervo", "Francisco de Goya", "L'architecte pose avec le plan d'une église de Madrid."),
			e("turner-1835", "1835", 640, 475, "L'Incendie du Parlement", "Turner", "La foule regarde brûler Westminster depuis la Tamise."),
			e("homer-1864", "1864", 567, 640, "La Pipe de bruyère", "Winslow Homer", "Deux volontaires de l'Union au repos."),
			e("morisot-1873", "1873", 640, 409, "La Lecture", "Berthe Morisot", "Morisot peint sa sœur Edma."),
			e("gogh-1890", "1890", 640, 638, "Adeline Ravoux", "Vincent van Gogh", "La fille de l'aubergiste d'Auvers."),
			e("sargent-1898", "1898", 302, 640, "Lisa Colt Curtis", "John Singer Sargent", "Une parente de la famille Colt, peinte peu après son mariage."),
			e("modigliani-1918", "vers 1917-1918", 475, 640, "Portrait de femme", "Amedeo Modigliani", "Le visage simplifié jusqu'à devenir un signe."),
			e("mondrian-1927", "1927", 633, 640, "Composition avec rouge, jaune et bleu", "Piet Mondrian", "Des lignes droites et trois couleurs.")
		].join("\n")),
		css: ".demo-cimaise { color: #111; font: 400 16px/1.5 system-ui, sans-serif; }\n.demo-cimaise.cimaise-prete { height: 100vh; height: 100dvh; --cimaise-panneau: #000; --cimaise-encre: #f2f2f2; }\n.demo-cimaise ul { margin: 0; padding: 0; list-style: none; }\n.demo-cimaise h2 { margin: 0 0 8px; font: 500 30px/1.1 Georgia, serif; }"
	}
};
export { n as default };
