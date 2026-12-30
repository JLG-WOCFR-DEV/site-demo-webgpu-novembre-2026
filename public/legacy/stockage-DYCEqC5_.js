var e = /^[a-z][a-z0-9-]*$/;
function t(t) {
	if (!e.test(t.domaine) || !e.test(t.nom)) throw Error(`stockage : domaine « ${t.domaine} » ou nom « ${t.nom} » mal formé (a-z, 0-9, -)`);
	let n = t.version ?? 1;
	if (!Number.isInteger(n) || n < 1) throw Error(`stockage : version ${n} (entier ≥ 1)`);
	return {
		domaine: t.domaine,
		nom: t.nom,
		version: n,
		portee: t.portee ?? "local",
		anciennes: t.anciennes ?? [],
		conversion: t.conversion,
		texte: `presse:${t.domaine}.${t.nom}@${n}`
	};
}
var n = {
	navRecents: t({
		domaine: "nav",
		nom: "recents"
	}),
	navTheme: t({
		domaine: "nav",
		nom: "theme"
	}),
	coqueStudioEffet: t({
		domaine: "coque",
		nom: "studio-effet"
	}),
	coqueDiapoCreateur: t({
		domaine: "coque",
		nom: "diapo-createur",
		anciennes: ["presse:diapo-createur.largeur@1", "presse-diapo-createur:largeur"],
		conversion: function(e) {
			return (t) => {
				let n = Number.parseFloat(t);
				return Number.isFinite(n) && n > 0 ? JSON.stringify({
					v: 1,
					tailles: { [e]: Math.round(n) }
				}) : null;
			};
		}("diapos")
	}),
	coqueVitrine: t({
		domaine: "coque",
		nom: "vitrine"
	}),
	coqueCreateur: t({
		domaine: "coque",
		nom: "createur"
	}),
	douceurNiveau: t({
		domaine: "douceur",
		nom: "niveau"
	}),
	couloirAttributs: t({
		domaine: "couloir",
		nom: "attributs",
		anciennes: ["couloir:attributs"]
	}),
	logosInstantanes: t({
		domaine: "logos",
		nom: "instantanes",
		anciennes: ["logos:instantanes"]
	}),
	diapoNotes: t({
		domaine: "diapo-createur",
		nom: "notes",
		anciennes: ["presse-diapo-createur:notes"]
	}),
	diapoBande: t({
		domaine: "diapo-createur",
		nom: "bande",
		anciennes: ["presse-diapo-createur:bande"]
	}),
	diapoExport: t({
		domaine: "diapo-createur",
		nom: "export",
		anciennes: ["presse-diapo-createur:export"]
	}),
	orbiteCourant: t({
		domaine: "orbite",
		nom: "courant",
		anciennes: ["presse:orbite:courant"]
	}),
	orbiteReglages: t({
		domaine: "orbite",
		nom: "reglages",
		anciennes: ["presse:orbite:reglages"]
	}),
	qualiteRendu: t({
		domaine: "qualite",
		nom: "mode"
	})
};
function r(e) {
	try {
		return (e === "session" ? globalThis.sessionStorage : globalThis.localStorage) ?? null;
	} catch {
		return null;
	}
}
var i = {
	lire(e, t) {
		if (!e) return null;
		try {
			return e.getItem(t);
		} catch {
			return null;
		}
	},
	ecrire(e, t, n) {
		if (!e) return !1;
		try {
			return e.setItem(t, n), !0;
		} catch {
			return !1;
		}
	},
	retirer(e, t) {
		if (e) try {
			e.removeItem(t);
		} catch {}
	}
};
function a(e, t = r(e.portee)) {
	if (!t || !e.anciennes.length || i.lire(t, e.texte) !== null) return null;
	for (let n of e.anciennes) {
		let r = i.lire(t, n);
		if (r === null) continue;
		let a = e.conversion ? e.conversion(r, n) : r;
		if (a === null) return i.retirer(t, n), {
			cle: e.texte,
			depuis: n,
			resultat: "abandonnee"
		};
		if (!i.ecrire(t, e.texte, a) || i.lire(t, e.texte) !== a) return {
			cle: e.texte,
			depuis: n,
			resultat: "echec"
		};
		for (let n of e.anciennes) i.retirer(t, n);
		return {
			cle: e.texte,
			depuis: n,
			resultat: "recopiee"
		};
	}
	return null;
}
function o(e, t = r(e.portee)) {
	a(e, t);
	let n = i.lire(t, e.texte);
	if (n === null) for (let n of e.anciennes) {
		let r = i.lire(t, n);
		if (r !== null) return e.conversion ? e.conversion(r, n) : r;
	}
	return n;
}
function s(e, t, n = r(e.portee)) {
	return i.ecrire(n, e.texte, t);
}
function c(e, t = r(e.portee)) {
	i.retirer(t, e.texte);
	for (let n of e.anciennes) i.retirer(t, n);
}
function l(e, t, n, i) {
	let a = o(e, i === void 0 ? r(e.portee) : i);
	if (a === null) return t;
	try {
		let e = JSON.parse(a);
		return n && !n(e) ? t : e;
	} catch {
		return t;
	}
}
function u(e, t, n) {
	let i;
	try {
		i = JSON.stringify(t);
	} catch {
		return !1;
	}
	return s(e, i, n === void 0 ? r(e.portee) : n);
}
export { l as a, o as i, s as n, c as o, u as r, n as t };
