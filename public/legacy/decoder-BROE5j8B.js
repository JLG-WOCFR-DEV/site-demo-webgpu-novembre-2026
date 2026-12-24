// src/gpu/decoder.ts
var e = (e) => e.startsWith("image/svg"), t = /* @__PURE__ */ new Map();
async function n(n) {
	let r = new URL(n.currentSrc || n.src, location.href);
	if (r.origin !== location.origin && r.protocol !== "blob:" && r.protocol !== "data:") return null;
	let i = t.get(r.href);
	return i || (i = fetch(r, { cache: "force-cache" }).then((e) => e.ok ? e.blob() : null).then((t) => t && !e(t.type) ? t : null).catch(() => null), t.set(r.href, i), i.then(() => setTimeout(() => t.delete(r.href), 2e3))), i;
}
async function r(e, t, r = n(e)) {
	let i = await r;
	if (i) try {
		return await createImageBitmap(i, t);
	} catch {}
	return createImageBitmap(e, t);
}
export { n, r as t };
