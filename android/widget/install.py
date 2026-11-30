"""Ajoute le widget au projet Android généré par Bubblewrap."""
import json
from pathlib import Path
import shutil
import sys
import xml.etree.ElementTree as ET
from urllib.parse import urljoin

root = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
src = root / "app/src/main"
manifest = src / "AndroidManifest.xml"
config = json.loads((root / "twa-manifest.json").read_text())
ns = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ns)
a = lambda key: "{" + ns + "}" + key
tree = ET.parse(manifest)
app = tree.getroot().find("application")
name = "app.carnet.widget.TodayWidget"
if not any(x.get(a("name")) == name for x in app.findall("receiver")):
    receiver = ET.SubElement(app, "receiver", {a("name"): name, a("label"): "Carnet · Aujourd’hui", a("exported"): "false"})
    filt = ET.SubElement(receiver, "intent-filter")
    ET.SubElement(filt, "action", {a("name"): "android.appwidget.action.APPWIDGET_UPDATE"})
    ET.SubElement(receiver, "meta-data", {a("name"): "android.appwidget.provider", a("resource"): "@xml/carnet_today_info"})
    tree.write(manifest, encoding="utf-8", xml_declaration=True)

java = src / "java/app/carnet/widget"
java.mkdir(parents=True, exist_ok=True)
shutil.copyfile(Path(__file__).with_name("TodayWidget.java"), java / "TodayWidget.java")
def resource(folder, filename, element):
    target = src / "res" / folder
    target.mkdir(parents=True, exist_ok=True)
    ET.ElementTree(element).write(target / (filename + ".xml"), encoding="utf-8", xml_declaration=True)

values = ET.Element("resources")
ET.SubElement(values, "string", {"name":"carnet_today_title"}).text = "Aujourd’hui"
ET.SubElement(values, "string", {"name":"carnet_today_url"}).text = urljoin("https://" + config["host"], config["startUrl"].split("?")[0]) + "?vue=jour"
resource("values", "carnet_today", values)
resource("layout", "carnet_today", ET.Element("TextView", {a(k):v for k,v in {
    "id":"@+id/carnet_today_button", "layout_width":"match_parent","layout_height":"match_parent","gravity":"center","padding":"8dp",
    "text":"@string/carnet_today_title","textSize":"18sp","textColor":"#1d2840","background":"#faf7ed"}.items()}))
resource("xml","carnet_today_info", ET.Element("appwidget-provider", {a(k):v for k,v in {
    "minWidth":"110dp","minHeight":"40dp","initialLayout":"@layout/carnet_today","updatePeriodMillis":"0",
    "resizeMode":"horizontal|vertical","widgetCategory":"home_screen"}.items()}))
