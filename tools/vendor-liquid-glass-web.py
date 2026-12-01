#!/usr/bin/env python3
"""Reprend le cœur de liquid-glass-web (pavlonekrasov/liquid-glass-web, MIT) dans src/vendor/liquid-glass-web/.

    python3 tools/vendor-liquid-glass-web.py <clone du dépôt>

- core/*.ts (l'optique, la fusion, la lisibilité, les ressorts : calcul pur, sans React ni DOM) et trois fichiers de
  engines/ sans React (unionWebgl.ts, webgl.ts, touchGlow.ts) : copiés tels quels, dans la même arborescence (leurs
  imports relatifs restent justes), précédés d'une ligne `// @ts-nocheck` (notre tsconfig a noUncheckedIndexedAccess,
  pas le leur) ; empreintes SHA-256 de l'original écrites dans EMPREINTES.json.
- Fins de ligne : LF (un clone Windows peut être en CRLF) ; l'empreinte est celle du texte en LF, et le test
  (vendor.test.ts) normalise de même ce qu'il relit.
- Non repris : les composants et le crochet React (primitives/, components/, engines/useLiquidGlass.ts, HicStage.tsx),
  dont l'adaptateur Presse (surface.ts, écrit à la main) tient lieu.
Le script échoue si un fichier attendu manque (l'amont a changé de forme : relire avant d'adapter la liste).
"""
import hashlib, json, pathlib, subprocess, sys

amont = pathlib.Path(sys.argv[1])
dest = pathlib.Path(__file__).resolve().parent.parent / "src/vendor/liquid-glass-web"
src = amont / "packages/liquid-glass-web/src"
ENTETE = "// @ts-nocheck — repris tel quel de pavlonekrasov/liquid-glass-web (voir README.md) ; seule cette ligne est ajoutée.\n"
CRLF = bytes([13, 10])
LF = bytes([10])

FICHIERS = [
    "core/color.ts", "core/cssColor.ts", "core/sdf.ts", "core/overlay.ts", "core/optics.ts", "core/legibility.ts",
    "core/motion.ts", "core/hicShaders.ts", "core/union.ts", "core/presets.ts", "core/initScript.ts", "core/index.ts",
    "engines/unionWebgl.ts", "engines/webgl.ts", "engines/touchGlow.ts",
]
reels = sorted(str(p.relative_to(src)).replace("\\", "/") for p in (src / "core").glob("*.ts"))
attendus = sorted(f for f in FICHIERS if f.startswith("core/"))
assert reels == attendus, f"core/ a changé : {reels}"

empreintes = {}
for nom in FICHIERS:
    brut = (src / nom).read_bytes().replace(CRLF, LF)
    for interdit in (b'from "react"', b"from 'react'", b'from "motion'):
        assert interdit not in brut, f"{nom} dépend de React ou de Motion"
    empreintes[nom] = hashlib.sha256(brut).hexdigest()
    cible = dest / nom
    cible.parent.mkdir(parents=True, exist_ok=True)
    cible.write_bytes(ENTETE.encode() + brut)
(dest / "LICENSE").write_bytes((amont / "LICENSE").read_bytes().replace(CRLF, LF))
version = json.loads((amont / "packages/liquid-glass-web/package.json").read_text(encoding="utf-8"))["version"]
commit = subprocess.run(["git", "-C", str(amont), "log", "-1", "--format=%H %cI"], capture_output=True, text=True).stdout.strip()
(dest / "EMPREINTES.json").write_text(
    json.dumps({"depot": "https://github.com/pavlonekrasov/liquid-glass-web", "version": version, "commit": commit, "sha256": empreintes}, indent=2, ensure_ascii=False) + "\n",
    encoding="utf-8",
)
print(f"{commit} (v{version}) : {len(FICHIERS)} fichiers")
