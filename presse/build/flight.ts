import type { Plugin } from "vite";

/**
 * Essai du lot 4b (src/presse/vol-natif.ts) : le départ a demandé la transition native (n), le navigateur l'a, le
 * mouvement n'est pas réduit, et cette page est la photo entière (data-flight-fill) : on accepte la transition et on
 * attend pagereveal. La transition est là et l'image prête : l'image plein écran, nommée « presse-vol », est la capture
 * d'arrivée ; le navigateur la fait voler depuis la page d'avant, puis elle s'efface sur la page. Sinon (pas de
 * transition, image pas prête) : on saute la transition et l'image est posée pour le vol JavaScript (pose).
 * Durée et courbe : celles du vol JavaScript (flight.ts, fly). S'insère dans FLIGHT_INLINE (f, h, pose) : voir
 * FLIGHT_NATIF_INLINE, posé seulement sur les pages qui portent data-flight-fill.
 */
export const VOL_NATIF_INLINE = `if(f.n&&window.CSSViewTransitionRule&&"onpagereveal"in window&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&(h.dataset.flightFill||"").split(/\\s+/).indexOf(f.id)>=0){var ms=Math.round(Math.min(950,560+Math.hypot(f.x,f.y)*.35)),s=document.createElement("style");s.setAttribute("data-presse-vol-natif","");s.textContent="@view-transition{navigation:auto}::view-transition-group(presse-vol){animation-duration:"+ms+"ms;animation-timing-function:cubic-bezier(0.65,0,0.15,1)}::view-transition-old(presse-vol),::view-transition-new(presse-vol){height:100%;object-fit:cover}";document.head.appendChild(s);var w=window.__presseVolNatif={attente:1,natif:0};addEventListener("pagereveal",function(ev){var v=ev.viewTransition,i=new Image();i.src=f.src;i.alt="";i.decoding="sync";i.setAttribute("aria-hidden","true");i.className="presse-flight presse-vol-natif";w.attente=0;if(v&&i.complete&&i.naturalWidth){i.style.cssText="position:fixed;z-index:2147483000;left:0;top:0;width:100vw;height:100vh;object-fit:cover;pointer-events:none;margin:0;max-width:none;view-transition-name:presse-vol";h.appendChild(i);sessionStorage.removeItem("presse:flight");w.natif=1;w.el=i;var fin=function(){s.remove();i.style.viewTransitionName="none";i.animate([{opacity:1},{opacity:0}],{duration:520,fill:"forwards"}).finished.then(function(){i.remove()},function(){i.remove()})};v.finished.then(fin,fin)}else{if(v)v.skipTransition();s.remove();pose()}dispatchEvent(new Event("presse:vol-natif"))},{once:true});return}`;

/**
 * Le passage, côté construction : un script en ligne, en tête de chaque page.
 * Si la page précédente a noté une photo en partance pour cette adresse
 * (src/presse/flight.ts), il la pose aussitôt à sa place d'avant, avant le
 * premier dessin : l'image ne quitte pas l'écran pendant le chargement. Le
 * module de la page la reprend ensuite (window.__presseFlight).
 */
export const FLIGHT_INLINE = `(()=>{try{var f=JSON.parse(sessionStorage.getItem("presse:flight")||"null");if(!f||Date.now()-f.t>15e3)return;if(f.to){var u=new URL(f.to,location.href);if(u.pathname!==location.pathname||u.search!==location.search)return}var i=new Image();i.src=f.src;i.alt="";i.decoding="sync";i.setAttribute("aria-hidden","true");i.className="presse-flight";i.style.cssText="position:fixed;z-index:2147483000;left:"+f.x+"px;top:"+f.y+"px;width:"+f.w+"px;height:"+f.h+"px;object-fit:cover;border-radius:"+f.r+"px;pointer-events:none;margin:0;max-width:none";document.documentElement.appendChild(i);var t=f.tt,e=null;if(t){e=document.createElement("div");e.className="presse-flight-title";e.setAttribute("aria-hidden","true");e.textContent=t.text;e.style.cssText="position:fixed;z-index:2147483001;left:"+t.x+"px;top:"+t.y+"px;margin:0;white-space:pre;pointer-events:none;transform-origin:0 0;font:"+t.font+";color:"+t.color+";letter-spacing:"+t.ls+";text-transform:"+t.tt+";font-variation-settings:"+t.fvs;document.documentElement.appendChild(e)}window.__presseFlight={f:f,el:i,tt:e}}catch(e){}})()`;

/**
 * Le passage avec l'essai du lot 4b, pour les pages qui sont une photo entière (`<html data-flight-fill>`) : la pose
 * du vol JavaScript devient une fonction (pose), appelée tout de suite, ou après pagereveal si la transition native ne
 * porte pas le vol. Les autres pages gardent FLIGHT_INLINE tel quel.
 */
const DEBUT_POSE = "return}var i=new Image();";
const FIN_POSE = "window.__presseFlight={f:f,el:i,tt:e}}catch";
export const FLIGHT_NATIF_INLINE = FLIGHT_INLINE.replace(DEBUT_POSE, "return}var h=document.documentElement,pose=function(){var i=new Image();").replace(
  FIN_POSE,
  `window.__presseFlight={f:f,el:i,tt:e}};${VOL_NATIF_INLINE}pose()}catch`,
);

/**
 * Le balayage ASCII (src/presse/sweep.ts), à l'arrivée : si la page précédente
 * est partie balayée vers celle-ci, le papier est posé avant le premier dessin ;
 * le module le retire en révélant la page. Filet : il s'en va seul après 3 s.
 */
export const SWEEP_INLINE = `(()=>{try{var m=document.querySelector('meta[name="presse-transition"]');if(!m||m.content!=="ascii"||!navigator.gpu||matchMedia("(prefers-reduced-motion: reduce)").matches)return;var d=JSON.parse(sessionStorage.getItem("presse:sweep")||"null");if(!d||Date.now()-d.t>15e3)return;var u=new URL(d.to,location.href);if(u.pathname!==location.pathname)return;var c=document.createElement("div");c.className="presse-sweep-cover";c.setAttribute("aria-hidden","true");c.style.cssText="position:fixed;inset:0;z-index:2147482998;pointer-events:none;background:"+d.paper;document.documentElement.appendChild(c);window.__presseSweep={d:d,cover:c};setTimeout(function(){c.remove()},3e3)}catch(e){}})()`;

/**
 * La chorégraphie d'entrée (src/presse/intro.ts) : si <html data-presse-intro>,
 * un rideau à compteur est posé avant le premier dessin, une fois par session
 * et par page, sauf en arrivant par le balayage. Filet : il s'en va seul après 6 s.
 */
export const INTRO_INLINE = `(()=>{try{var h=document.documentElement,d=h.dataset;if(d.presseIntro===undefined||matchMedia("(prefers-reduced-motion: reduce)").matches)return;var k="presse:intro:"+location.pathname;if(sessionStorage.getItem(k))return;var s=JSON.parse(sessionStorage.getItem("presse:sweep")||"null");if(s&&Date.now()-s.t<15e3)return;sessionStorage.setItem(k,"1");var bg=d.presseIntro||getComputedStyle(h).backgroundColor||"#efeee8",m=/^#?([0-9a-f]{6})$/i.exec(bg),dark=m?(function(n){return((n>>16&255)*.299+(n>>8&255)*.587+(n&255)*.114)<128})(parseInt(m[1],16)):false,ink=dark?"#f1efe8":"#121212";var c=document.createElement("div");c.className="presse-intro";c.setAttribute("aria-hidden","true");c.style.cssText="position:fixed;inset:0;z-index:2147482995;background:"+bg+";color:"+ink;var lab=(d.presseIntroLabel||document.title).replace(/[<&]/g,"");c.innerHTML='<div style="position:absolute;left:5vw;bottom:7vh;font:500 12px/1.4 IBM Plex Mono,ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase">'+lab+'</div><div class="pi-num" style="position:absolute;right:5vw;bottom:6vh;font:900 clamp(64px,14vw,200px)/.8 Archivo Variable,Arial,sans-serif;font-variation-settings:\\'wdth\\' 125">000</div><div class="pi-bar" style="position:absolute;left:0;bottom:0;width:100%;height:2px;background:currentColor;transform-origin:left;scale:0 1"></div>';h.appendChild(c);h.classList.add("presse-intro-pending");window.__presseIntro={el:c,num:c.querySelector(".pi-num"),bar:c.querySelector(".pi-bar"),t0:performance.now()};setTimeout(function(){if(c.isConnected&&window.__presseIntro){c.remove();h.classList.remove("presse-intro-pending")}},6e3)}catch(e){}})()`;

/**
 * Moteur de temps (src/presse/timeline.ts) : masque les [data-anim] d'entrée avant le premier dessin, pour qu'ils ne
 * clignent pas entre le HTML et leur état de départ. Sans script au bout de 4 s, ils reparaissent.
 */
export const ANIM_INLINE = `(()=>{try{var h=document.documentElement;if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;h.classList.add("presse-anim");var s=document.createElement("style");s.textContent='html.presse-anim [data-anim]:not([data-anim-ready]):not([data-anim-trigger]),html.presse-anim [data-anim][data-anim-trigger=entree]:not([data-anim-ready]),html.presse-anim [data-anim][data-anim-trigger=chargement]:not([data-anim-ready]){opacity:0}';document.head.appendChild(s);setTimeout(function(){if(!window.__presseAnim)h.classList.remove("presse-anim")},4e3)}catch(e){}})()`;

/** transition : "ascii" pose le balayage entre les pages du site (une balise meta lue par le script). */
export function presseFlight(opts: { transition?: "ascii" } = {}): Plugin {
  return {
    name: "presse-flight",
    transformIndexHtml: (html: string) => [
      ...(opts.transition ? [{ tag: "meta", attrs: { name: "presse-transition", content: opts.transition }, injectTo: "head" as const }] : []),
      // Essai du lot 4b : seules les pages qui sont une photo entière peuvent recevoir le vol natif.
      { tag: "script", children: /<html[^>]*\sdata-flight-fill=/i.test(html) ? FLIGHT_NATIF_INLINE : FLIGHT_INLINE, injectTo: "head" },
      ...(opts.transition ? [{ tag: "script", children: SWEEP_INLINE, injectTo: "head" as const }] : []),
      { tag: "script", children: INTRO_INLINE, injectTo: "head" as const },
      { tag: "script", children: ANIM_INLINE, injectTo: "head" as const },
    ],
  };
}
