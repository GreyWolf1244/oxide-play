#!/usr/bin/env bash
# Build Graphite's Android APK in the Hark sandbox (aarch64, shared JDK 17 + Android SDK 34 + Gradle 8.7 toolchain).
#   ./build.sh                 -> :app:assembleRelease (signed with ../../android-keystore, see PROJECT.md)
#   ./build.sh <gradle tasks>  -> anything else
# Web assets must be synced first: (cd .. && npm run android:sync)
set -e
T=/workspace/projects/3377bc82-0a88-4030-89bf-22970d94a6c4/work/toolchain   # shared JDK17/SDK/Gradle (read-only)
source $T/env.sh
export GRADLE_RO_DEP_CACHE=$T/gradle-home/caches
export GRADLE_USER_HOME="$(cd "$(dirname "$0")" && pwd)/../../.gradle-home"
startproxy
cd "$(dirname "$0")"
trap 'pkill -f "[l]ocalproxy.py" || true' EXIT
gradle $AAPT2_OVERRIDE ${@:-:app:assembleRelease} --console=plain
