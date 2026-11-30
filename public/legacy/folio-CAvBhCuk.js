var e = {
	minimale: "La vue initiale et les filtres se règlent ici. Les figures, leurs titres et leurs notices sont le contenu HTML de la collection.",
	parametres: [{
		cle: "vue",
		type: "selecteur",
		libelle: "Vue initiale",
		groupe: "Disposition",
		defaut: "bande",
		attribut: "data-folio",
		options: [
			{
				valeur: "bande",
				libelle: "Bande"
			},
			{
				valeur: "grille",
				libelle: "Grille"
			},
			{
				valeur: "album",
				libelle: "Album"
			}
		]
	}, {
		cle: "filtres",
		type: "interrupteur",
		libelle: "Recherche et filtres",
		groupe: "Collection",
		defaut: !0,
		attribut: "data-folio-filtres",
		ecriture: {
			oui: "",
			non: "non"
		}
	}],
	demo: {
		racine: "[data-folio]",
		fond: "#faf9f5",
		consigne: "Glissez la bande, ouvrez un tirage ou choisissez une famille.",
		html: `<section data-folio="bande" data-folio-filtres aria-label="Collection de tirages"><div data-folio-piste>
${[
			[
				"pont",
				"Paysages",
				"Le pont rouge",
				"La ligne du tablier rejoint la falaise au-dessus de la baie.",
				1728,
				1150
			],
			[
				"fig",
				"Atelier",
				"Coupe de figue",
				"La chair ouverte tranche sur la surface mate de la pierre.",
				1408,
				1408
			],
			[
				"lac",
				"Paysages",
				"Ligne d’eau",
				"Le lac dessine une courbe entre les collines sèches.",
				1728,
				1150
			],
			[
				"steel",
				"Atelier",
				"Acier poli",
				"Un cylindre recueille la lumière sur un fond d’ardoise.",
				1408,
				1408
			],
			[
				"jardin",
				"Paysages",
				"Sous les pins",
				"Le bois de la maison disparaît derrière les azalées.",
				1728,
				1150
			],
			[
				"flower",
				"Atelier",
				"Renoncule",
				"Les pétales blancs se détachent sur le gris du fond.",
				1408,
				1408
			]
		].map(([e, t, n, r, i, a]) => `  <figure data-folio-famille="${t}" style="--folio-largeur:${i === a ? 15 : 22}rem"><img src="plates/${e}.jpg" width="${i}" height="${a}" alt="${n}"><figcaption><h2>${n}</h2><p>${r}</p></figcaption></figure>`).join("\n")}
</div></section>`,
		css: "body { margin: 0; color: #25241f; font-family: 'Archivo Variable', Arial, sans-serif; } [data-folio] { padding: clamp(12px,3vw,40px); }"
	}
};
export { e as default };
