// src/registre/parametres/recit.ts
var e = {
	minimale: "Un récit se règle surtout par ses données (place des pièces, palettes, lieux) : elles s'écrivent dans les blocs du Créateur. Seule la profondeur des paliers est un simple nombre.",
	rendu: "L'eau, les rayons et la lampe sont dessinés en WebGPU ; sans carte graphique, le module garde le dégradé de la feuille, les paliers et la profondeur qui défile.",
	parametres: [{
		cle: "milieu",
		type: "curseur",
		libelle: "Deuxième palier",
		groupe: "Profondeur",
		min: 50,
		max: 1500,
		pas: 50,
		defaut: 200,
		unite: "m",
		attribut: "data-recit-palier",
		cible: "#demo-palier-2",
		aide: "La lumière du jour s'éteint avec la profondeur : à 200 m, il en reste moins de la moitié."
	}, {
		cle: "fond",
		type: "curseur",
		libelle: "Dernier palier",
		groupe: "Profondeur",
		min: 1500,
		max: 11e3,
		pas: 100,
		defaut: 4e3,
		unite: "m",
		attribut: "data-recit-palier",
		cible: "#demo-palier-3",
		aide: "La profondeur affichée glisse d'un palier au suivant pendant qu'on défile."
	}],
	demo: {
		racine: "[data-recit]",
		fond: "#0d0d10",
		consigne: "Défilez pour descendre ; bougez le pointeur (la lampe), appuyez pour lancer une onde.",
		html: "<section class=\"demo-descente\" data-recit=\"descente\" aria-label=\"Une descente en trois paliers\">\n  <div class=\"fond\" data-recit-fond aria-hidden=\"true\"></div>\n  <p class=\"jauge\" data-recit-jauge aria-hidden=\"true\"></p>\n  <article data-recit-palier=\"0\"><h2>La surface</h2><p>Le jour entre en biais.</p></article>\n  <article id=\"demo-palier-2\" data-recit-palier=\"200\"><h2>Le crépuscule</h2><p>Il reste trop peu de lumière pour les plantes.</p></article>\n  <article id=\"demo-palier-3\" data-recit-palier=\"4000\"><h2>La plaine</h2><p>Une neige lente qui ne cesse jamais.</p></article>\n</section>",
		css: ".demo-descente { position: relative; color: #f2eee4; font: 400 18px/1.5 system-ui, sans-serif; background: linear-gradient(#0d4c69, #06304c 25%, #031627 55%, #0d0d10); }\n.demo-descente.est-gpu { background: none; }\n.demo-descente .fond { position: sticky; top: 0; height: 100vh; margin-bottom: -100vh; }\n.demo-descente canvas { display: block; width: 100%; height: 100%; }\n.demo-descente .jauge { position: sticky; top: calc(100vh - 40px); z-index: 1; height: 0; margin: 0 24px; text-align: right; font: 500 14px/1 ui-monospace, monospace; }\n.demo-descente article { position: relative; display: grid; align-content: center; min-height: 100vh; padding: 0 clamp(24px, 9vw, 120px); }\n.demo-descente h2 { margin: 0; font: 600 clamp(40px, 8vw, 104px)/0.95 Georgia, serif; }\n.demo-descente article p { max-width: 36ch; }"
	}
};
export { e as default };
