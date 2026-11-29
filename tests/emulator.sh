#!/bin/bash
# Test de l'APK dans un telephone Android virtuel ; resultats dans out/
set -x
OUT=out; mkdir -p $OUT
PKG=fr.brume.app
adb install -r app/build/outputs/apk/debug/app-debug.apk > $OUT/emu-install.txt 2>&1
adb shell pm grant $PKG android.permission.ACCESS_FINE_LOCATION
adb shell pm grant $PKG android.permission.ACCESS_COARSE_LOCATION
adb shell pm grant $PKG android.permission.ACTIVITY_RECOGNITION
adb emu geo fix 2.2945 48.8584
adb logcat -c
adb shell am start -n $PKG/.MainActivity
sleep 30
adb exec-out screencap -p > $OUT/emu-01-accueil.png
# trouver le bouton "Commencer" dans l'arbre d'accessibilite, sinon toucher le bas de l'ecran
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml $OUT/emu-ui.xml >/dev/null 2>&1
B=$(grep -o 'Commencer[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' $OUT/emu-ui.xml | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]' | head -1)
if [ -n "$B" ]; then
  read X1 Y1 X2 Y2 <<< $(echo $B | tr '[],' '   ')
  X=$(( (X1+X2)/2 )); Y=$(( (Y1+Y2)/2 )); echo "bouton trouve $X $Y" > $OUT/emu-tap.txt
else
  S=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${S%x*}; H=${S#*x}
  X=$((W/2)); Y=$((H*93/100)); echo "bouton non trouve, tap $X $Y" > $OUT/emu-tap.txt
fi
adb shell input tap $X $Y
sleep 25
adb exec-out screencap -p > $OUT/emu-02-carte.png
for i in 1 2 3 4 5 6; do adb emu geo fix $(echo "2.2945 + $i*0.0004" | bc) $(echo "48.8584 + $i*0.0001" | bc); sleep 4; done
sleep 8
adb exec-out screencap -p > $OUT/emu-03-marche.png
# ouvrir "Journees" : 2e bouton de la barre du bas
S=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${S%x*}; H=${S#*x}
adb shell input tap $((W*37/100)) $((H*95/100)); sleep 3
adb exec-out screencap -p > $OUT/emu-04-journees.png
adb logcat -d > $OUT/emu-logcat-full.txt
grep -iE "chromium|Console|AndroidRuntime|FATAL|fr.brume" $OUT/emu-logcat-full.txt | tail -300 > $OUT/emu-logcat.txt
adb shell dumpsys activity activities | grep -i "fr.brume" | head -5 > $OUT/emu-activity.txt
exit 0
