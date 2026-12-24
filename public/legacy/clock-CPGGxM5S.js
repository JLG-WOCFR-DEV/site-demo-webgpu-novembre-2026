var e = 1, t = 0, n = 0, r = !0, i = 1e3 / 60, a = -1, o = -1, s = 0;
function c(e, t = !1) {
	if (r && e !== a) {
		if (t && (a = -1), Math.abs(e - performance.now()) > 250) a = o = -1;
		else {
			if (a > 0) {
				let t = e - a;
				t > 3 && t < 50 && (i += (t - i) * .1);
			}
			a = e, o = e + i;
		}
	}
}
var l = () => {
	let e = performance.now(), t = o > 0 && e - a < i ? o : e;
	return s = Math.max(s, t);
}, u = () => l();
function d() {
	let r = u();
	return e === 1 && t === 0 ? r : n + (r - t) / e;
}
if (typeof location < "u") {
	new URLSearchParams(location.search).get("presse-heure") === "maintenant" && (r = !1);
	let i = Number(new URLSearchParams(location.search).get("presse-ralenti"));
	i > 0 && i !== 1 && function(r) {
		let i = d();
		t = u(), n = i, e = r > 0 ? r : 1;
	}(i);
}
export { d as n, c as t };
