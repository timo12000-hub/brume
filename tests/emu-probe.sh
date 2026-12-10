#!/bin/bash
# Scenario pilote dans le vrai WebView du telephone virtuel (Chrome DevTools Protocol)
OUT=out; mkdir -p $OUT; PKG=fr.brume.app
adb install -r app/build/outputs/apk/debug/app-debug.apk > $OUT/install.txt 2>&1
for p in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACTIVITY_RECOGNITION POST_NOTIFICATIONS; do adb shell pm grant $PKG android.permission.$p; done
adb emu geo fix 2.2945 48.8584
adb logcat -c
adb shell am start -n $PKG/.MainActivity
sleep 20
PID=$(adb shell pidof $PKG | tr -d '\r')
SOCK=$(adb shell cat /proc/net/unix | grep -o "webview_devtools_remote_[0-9]*" | head -1)
echo "pid=$PID sock=$SOCK" | tee $OUT/cdp.txt
adb forward tcp:9222 localabstract:$SOCK
curl -s http://127.0.0.1:9222/json/version >> $OUT/cdp.txt
timeout 1500 node tests/emu-probe.js $OUT 2>&1 | tee $OUT/probe.txt
adb shell dumpsys gfxinfo $PKG > $OUT/gfxinfo.txt
adb logcat -d | grep -iE "chromium|Console|AndroidRuntime|FATAL|BRUME" | tail -400 > $OUT/logcat.txt
exit 0
