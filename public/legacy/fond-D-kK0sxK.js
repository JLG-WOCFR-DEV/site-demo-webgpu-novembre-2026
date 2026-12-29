// src/registre/parametres/fond.ts
var e = {
	rendu: "La toile est calculée en WebGPU sous le contenu ; sans WebGPU, des dégradés CSS fixes gardent les mêmes couleurs, et en mouvement réduit une image fixe.",
	parametres: [
		{
			cle: "style",
			type: "selecteur",
			libelle: "Style",
			groupe: "Fond",
			affichage: "segments",
			options: [
				{
					valeur: "degrade",
					libelle: "Dégradé"
				},
				{
					valeur: "grain",
					libelle: "Grain"
				},
				{
					valeur: "rayons",
					libelle: "Rayons"
				}
			],
			defaut: "degrade",
			attribut: "data-fond"
		},
		{
			cle: "forme",
			type: "selecteur",
			libelle: "Forme",
			groupe: "Fond",
			affichage: "segments",
			options: [
				{
					valeur: "vague",
					libelle: "Vague"
				},
				{
					valeur: "coins",
					libelle: "Coins"
				},
				{
					valeur: "ondes",
					libelle: "Ondes"
				},
				{
					valeur: "bulles",
					libelle: "Bulles"
				}
			],
			defaut: "vague",
			attribut: "data-fond-forme",
			si: {
				champ: "style",
				valeurs: ["grain"]
			}
		},
		{
			cle: "origine",
			type: "selecteur",
			libelle: "Origine",
			groupe: "Fond",
			affichage: "liste",
			options: [
				{
					valeur: "haut",
					libelle: "Haut"
				},
				{
					valeur: "centre",
					libelle: "Centre"
				},
				{
					valeur: "bas",
					libelle: "Bas"
				},
				{
					valeur: "haut-gauche",
					libelle: "Haut, à gauche"
				},
				{
					valeur: "haut-droite",
					libelle: "Haut, à droite"
				}
			],
			defaut: "haut",
			attribut: "data-fond-origine",
			si: {
				champ: "style",
				valeurs: ["rayons"]
			}
		},
		{
			cle: "force",
			type: "curseur",
			libelle: "Force",
			groupe: "Fond",
			min: 0,
			max: 1,
			pas: .05,
			defaut: .6,
			attribut: "data-fond-force"
		},
		{
			cle: "grain",
			type: "curseur",
			libelle: "Grain",
			groupe: "Fond",
			min: 0,
			max: 1,
			pas: .05,
			defaut: 0,
			auto: "0, ou 0,3 pour le style Grain",
			attribut: "data-fond-grain"
		},
		{
			cle: "vitesse",
			type: "curseur",
			libelle: "Vitesse",
			groupe: "Mouvement",
			min: 0,
			max: 3,
			pas: .1,
			defaut: 1,
			attribut: "data-fond-vitesse",
			aide: "0 : une image fixe."
		},
		{
			cle: "instant",
			type: "curseur",
			libelle: "Instant de départ",
			groupe: "Mouvement",
			min: 0,
			max: 999,
			pas: 1,
			defaut: 0,
			unite: "s",
			attribut: "data-fond-instant",
			aide: "Une autre composition du même fond."
		},
		{
			cle: "couleurs",
			type: "texte",
			libelle: "Couleurs",
			groupe: "Couleurs",
			defaut: "",
			attribut: "data-fond-couleurs",
			aide: "Une à cinq couleurs #rrggbb. Vide : celles de la page, où le texte reste lisible."
		}
	],
	demo: {
		racine: "[data-fond]",
		fond: "#0d0d10",
		sombre: !0,
		html: "<section class=\"scene-fond\" data-fond=\"degrade\">\n  <p>Aux couleurs du site</p>\n  <h2>Un fond qui vit,<br />un texte qui se lit</h2>\n</section>",
		css: ".scene-fond { --spot: #ff5a36; min-height: 100vh; display: grid; align-content: end; gap: 10px; padding: clamp(24px, 6vw, 64px); background-color: #0d0d10; color: #f0ede6; }\n.scene-fond p { margin: 0; font-size: 15px; }\n.scene-fond h2 { margin: 0; font-size: clamp(34px, 7vw, 76px); line-height: 1.02; letter-spacing: -0.02em; }"
	}
};
export { e as default };
