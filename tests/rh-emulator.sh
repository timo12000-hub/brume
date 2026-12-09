#!/usr/bin/env bash
# Scénario complet sur un téléphone virtuel Android 14 (Pixel 6).
OUT=out; mkdir -p $OUT; LOG=$OUT/telephone-log.txt; : > $LOG
PKG=ch.timozer.routeshiver
OK=0; KO=0
say() { echo "$*" | tee -a $LOG; }
check() { if [ "$2" = "1" ]; then OK=$((OK+1)); say "OK    $1 ${3:+: $3}"; else KO=$((KO+1)); say "ECHEC $1 ${3:+: $3}"; fi; }
shot() { adb exec-out screencap -p > "$OUT/tel-$1.png"; }
ui() { python3 tests/ui.py "$@"; }
has() { ui has "$1" >/dev/null 2>&1 && echo 1 || echo 0; }
waitfor() { for i in $(seq 1 $2); do [ "$(has "$1")" = 1 ] && return 0; sleep 2; done; return 1; }

adb root >/dev/null 2>&1; sleep 4; adb wait-for-device
say "== Installation"
R=$(adb install -r app/RoutesHiver.apk 2>&1 | tail -1); check "installation de l'APK" $([ "$R" = "Success" ] && echo 1 || echo 0) "$R"
V=$(adb shell dumpsys package $PKG | grep -m1 versionName | tr -d ' \r'); say "     $V"
adb shell pm grant $PKG android.permission.ACCESS_FINE_LOCATION
adb shell pm grant $PKG android.permission.ACCESS_COARSE_LOCATION
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
adb shell settings put secure location_mode 3
# position simulée : Genève
adb emu geo fix 6.1432 46.2044 400; sleep 2; adb emu geo fix 6.1432 46.2044 400
adb logcat -c

say "== Démarrage"
adb shell am start -W -n $PKG/.MainActivity | grep -E "Status|TotalTime" | tee -a $LOG
sleep 12; shot 01-ouverture
check "écran d'accueil affiché" $(has "Comparer les itinéraires")
check "appli toujours ouverte" $(adb shell pidof $PKG >/dev/null && echo 1 || echo 0)

say "== Ma position (GPS)"
ui tap "Ma position" | tee -a $LOG
sleep 3; adb emu geo fix 6.1432 46.2044 400
# le bouton s'appelle aussi « Ma position » : on attend que le champ départ le contienne (2 occurrences)
for i in $(seq 1 12); do [ "$(ui texts | grep -c "Ma position")" -ge 2 ] && break; adb emu geo fix 6.1432 46.2044 400; sleep 2; done
ui texts > $OUT/tel-textes-position.txt
check "position GPS reçue" $([ "$(grep -c "Ma position" $OUT/tel-textes-position.txt)" -ge 2 ] && echo 1 || echo 0) "$(grep -m1 -iE "introuvable|refus|Active la" $OUT/tel-textes-position.txt)"
shot 02-position

say "== Destination + calcul"
ui tap "Arrivée" | tee -a $LOG; sleep 1
adb shell input text "Courmayeur"; sleep 6
shot 03-suggestions
ui tap "Vallée d" | tee -a $LOG || ui tap "Courmayeur" | tee -a $LOG
sleep 1; adb shell input keyevent 111   # fermer le clavier
sleep 1; ui tap "Comparer les itinéraires" | tee -a $LOG
T0=$(date +%s)
waitfor "Conseillé" 45; T1=$(date +%s)
check "itinéraires calculés sur le téléphone" $(has "Conseillé") "$((T1-T0)) s"
sleep 3; shot 04-resultats
ui texts > $OUT/tel-textes-resultats.txt
say "     $(grep -m3 -E 'avec la météo|km' $OUT/tel-textes-resultats.txt | tr '\n' ' ' | cut -c1-200)"

say "== Panneau glissant"
# poignée du panneau : on la cherche via le titre
read X Y <<<$(python3 - <<'PY'
import subprocess,re,xml.etree.ElementTree as ET
subprocess.run(['adb','shell','uiautomator','dump','/sdcard/ui.xml'],capture_output=True)
x=subprocess.run(['adb','shell','cat','/sdcard/ui.xml'],capture_output=True,text=True).stdout
r=ET.fromstring(x[x.index('<hierarchy'):])
for n in r.iter('node'):
    if "Routes d'hiver" in (n.get('text') or ''):
        b=[int(v) for v in re.findall(r'\d+',n.get('bounds'))];print((b[0]+b[2])//2,b[1]-25);break
else: print(540,1300)
PY
)
say "     poignée vers $X,$Y"
adb shell input swipe $X $Y $X $((Y+1200)) 400; sleep 1.5; shot 05-replie
check "glisser vers le bas : panneau replié" $( [ "$(has "Quand partir")" = 0 ] || [ "$(has "Profil du trajet")" = 0 ] && echo 1 || echo 0)
Y2=$(python3 -c "print(2400-300)")
adb shell input swipe $X $((Y2+120)) $X 300 400; sleep 1.5; shot 06-plein-ecran
check "glisser vers le haut : panneau plein écran" $(has "Quand partir")

say "== Bouton retour"
adb shell input keyevent 4; sleep 1.5; shot 07-retour
check "retour : l'appli reste ouverte (panneau replié)" $(adb shell dumpsys activity activities | grep -q "ResumedActivity.*$PKG" && echo 1 || echo 0)

say "== Enregistrer + alertes"
adb shell input swipe $X 1700 $X 600 300; sleep 1
for i in 1 2 3; do [ "$(has "Enregistrer")" = 1 ] && break; adb shell input swipe 540 1900 540 900 300; sleep 1; done
ui tap "Enregistrer" | tee -a $LOG; sleep 3; shot 08-enregistre
check "trajet enregistré" $(has "Trajet enregistré")
sleep 5
ALARM=$(adb shell dumpsys alarm | grep -c "$PKG")
check "surveillance programmée (toutes les 3 h)" $([ "$ALARM" -gt 0 ] && echo 1 || echo 0) "$ALARM alarme(s)"

say "== Partager"
ui tap "Partager" | tee -a $LOG; sleep 3; shot 09-partage
check "menu de partage Android ouvert" $(adb shell dumpsys activity activities | grep -qiE "ResolverActivity|ChooserActivity|intentresolver" && echo 1 || echo 0)
adb shell input keyevent 4; sleep 2

say "== Notification d'alerte"
adb shell am broadcast -n $PKG/.AlertReceiver --ez selftest true | tee -a $LOG; sleep 3
NOTIF=$(adb shell dumpsys notification --noredact | grep -c "pkg=$PKG")
check "notification affichée" $([ "$NOTIF" -gt 0 ] && echo 1 || echo 0) "$NOTIF"
adb shell cmd statusbar expand-notifications; sleep 2; shot 10-notification
adb shell cmd statusbar collapse; sleep 1
# vérification réelle (météo des trajets enregistrés), sans planter
adb shell am broadcast -n $PKG/.AlertReceiver | tee -a $LOG; sleep 15
check "vérification météo en arrière-plan sans plantage" $(adb logcat -d | grep -qE "FATAL EXCEPTION.*|AndroidRuntime.*$PKG" && echo 0 || echo 1)

say "== Redémarrage de l'appli"
adb shell am force-stop $PKG; sleep 1; adb shell am start -W -n $PKG/.MainActivity >/dev/null; sleep 10; shot 11-relance
check "trajet enregistré conservé" $(ui texts | grep -q "→" && echo 1 || echo 0)

say "== Rotation"
adb shell settings put system accelerometer_rotation 0; adb shell settings put system user_rotation 1; sleep 4; shot 12-paysage
check "paysage sans plantage" $(adb shell pidof $PKG >/dev/null && echo 1 || echo 0)
adb shell settings put system user_rotation 0; sleep 2

say "== Journal"
adb logcat -d > $OUT/logcat.txt
grep -E "chromium.*(Uncaught|Error)|AndroidRuntime|FATAL" $OUT/logcat.txt | grep -v "Failed to load resource" | head -20 > $OUT/erreurs.txt
check "aucune erreur JavaScript ni plantage" $([ -s $OUT/erreurs.txt ] && echo 0 || echo 1) "$(head -c 300 $OUT/erreurs.txt)"
say ""
say "BILAN TELEPHONE : $OK OK, $KO échec(s)"
exit 0
