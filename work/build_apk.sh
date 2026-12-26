#!/usr/bin/env bash
# Build, align and sign the RIXXY MODZ APK.
#
#   ./work/build_apk.sh                      # use the server already in work/dec
#   ./work/build_apk.sh https://app.railway.app   # point at a new server first
#
# Needs a JDK. Set JAVA_HOME, or drop one at C:\Users\<you>\jdk21.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# JDK
if [ -z "${JAVA_HOME:-}" ]; then
  for candidate in "$HOME"/jdk21/jdk-* "/c/Program Files/Java"/*; do
    if [ -x "$candidate/bin/java" ] || [ -x "$candidate/bin/java.exe" ]; then
      export JAVA_HOME="$candidate"
      break
    fi
  done
fi
if [ -z "${JAVA_HOME:-}" ]; then
  echo "error: no JDK found. Set JAVA_HOME." >&2
  exit 1
fi
export PATH="$JAVA_HOME/bin:$PATH"

APKTOOL="${APKTOOL:-/tmp/opencode/tools/apktool_3.0.3.jar}"
BUILD_TOOLS="${BUILD_TOOLS:-/tmp/opencode/bt35/android-15}"
KEYSTORE="build/rixxy-release.jks"
KS_PASS="rixxy2026"

# Optional new server URL
if [ $# -ge 1 ]; then
  python work/repoint_server.py "$1"
fi

echo "== patch =="
python work/restore_key_check.py

echo "== build =="
java -jar "$APKTOOL" b work/dec -o build/unsigned-new.apk

echo "== align =="
MSYS2_ARG_CONV_EXCL='*' "$BUILD_TOOLS/zipalign.exe" -p -f 4 \
  build/unsigned-new.apk build/aligned-new.apk

echo "== sign =="
JAR="$(cygpath -w "$BUILD_TOOLS/lib/apksigner.jar" 2>/dev/null || echo "$BUILD_TOOLS/lib/apksigner.jar")"
java -jar "$JAR" sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --out build/RIXXY-MODZ-v23.apk build/aligned-new.apk
java -jar "$JAR" verify build/RIXXY-MODZ-v23.apk

echo
echo "done: build/RIXXY-MODZ-v23.apk"
