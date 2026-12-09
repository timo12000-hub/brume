#!/usr/bin/env bash
# Préparation du téléphone virtuel puis scénario complet (tests/rh-device.js).
OUT=out; mkdir -p $OUT; : > $OUT/telephone-log.txt
PKG=ch.timozer.routeshiver
adb root >/dev/null 2>&1; sleep 4; adb wait-for-device
# pas de fenêtres « ... ne répond pas » du système (lenteur du téléphone virtuel), laisser l'accueil se stabiliser
adb shell settings put global hide_error_dialogs 1
adb shell settings put global anr_show_background 0
# laisser les services Google finir leurs mises à jour du démarrage (sinon ils peuvent fermer les applis)
for i in $(seq 1 12); do adb shell dumpsys activity processes | grep -q "com.google.android.gms.persistent" && break; sleep 5; done
sleep 75
echo "== Installation" | tee -a $OUT/telephone-log.txt
R=$(adb install -r app/RoutesHiver.apk 2>&1 | tail -1)
echo "$( [ "$R" = Success ] && echo 'OK   ' || echo 'ECHEC') installation de l'APK normal : $R" | tee -a $OUT/telephone-log.txt
# copie de test (même appli, pilotable à distance) installée par-dessus
R2=$(adb install -r app/RoutesHiver-test.apk 2>&1 | tail -1); echo "     copie de test : $R2" | tee -a $OUT/telephone-log.txt
for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $PKG android.permission.$p; done
adb shell settings put secure location_mode 3
adb emu geo fix 6.1432 46.2044 400
adb logcat -c
node tests/rh-device.js $OUT
# si le système a fermé l'appli pendant le test (services Google), on refait le scénario une fois
if grep -q "has been closed" $OUT/telephone-log.txt; then
  echo "== Appli fermée par le système pendant le test : nouvel essai" | tee -a $OUT/telephone-log.txt
  grep -h "Killing.*routeshiver" <(adb logcat -d) | tail -2 | tee -a $OUT/telephone-log.txt
  sleep 30; adb shell am force-stop $PKG; adb shell pm clear $PKG >/dev/null
  for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $PKG android.permission.$p; done
  node tests/rh-device.js $OUT
fi
adb logcat -d > $OUT/logcat.txt
grep -E "FATAL EXCEPTION|chromium.*Uncaught" $OUT/logcat.txt | head -20 > $OUT/erreurs.txt
exit 0
