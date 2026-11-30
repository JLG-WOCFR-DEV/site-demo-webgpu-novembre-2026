#!/bin/sh
# Construit l’application locale et sa signature ad hoc.
set -eu
cd "$(dirname "$0")/../.."
CARGO_PROFILE_DEV_DEBUG=0 cargo +1.99.0 build --locked -p carnet-desktop
app=target/Carnet.app
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp target/debug/carnet-desktop "$app/Contents/MacOS/Carnet"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Carnet</string>
<key>CFBundleIdentifier</key><string>app.carnet.desktop</string>
<key>CFBundleDisplayName</key><string>Carnet</string>
<key>CFBundleName</key><string>Carnet</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIconFile</key><string>Carnet.icns</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>0.1.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
icons="$work/Carnet.iconset"
mkdir -p "$icons"
for n in 16 32 128 256 512; do
    sips -z "$n" "$n" public/carnet/icon-512.png --out "$icons/icon_${n}x${n}.png" >/dev/null
    double=$((n * 2))
    sips -z "$double" "$double" public/carnet/icon-512.png --out "$icons/icon_${n}x${n}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$app/Contents/Resources/Carnet.icns"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
echo "$PWD/$app"
