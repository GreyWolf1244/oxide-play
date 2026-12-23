#!/usr/bin/env bash
# Publish a Graphite Android release through Uplink (everyone with Graphite 1.0.0+ gets it under Settings -> Updates
# and the "Incoming transmission" banner on Home).
#
#   android/publish_update.sh ../../release/Graphite-1.1.0.apk "What changed" "Another change"
#
# First: bump versionCode + versionName in android/app/build.gradle (and "version" in package.json),
# `npm run android:sync`, `android/build.sh` (signs with work/graphite/android-keystore, the same key as always),
# copy app/build/outputs/apk/release/app-release.apk to work/graphite/release/Graphite-X.Y.Z.apk.
# Needs gws signed in to fyrefox.drew@gmail.com (the Drive that owns "Uplink - Graphite").
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APK=${1:?usage: ./publish_update.sh <apk> <note>...}; shift
ARGS=()
for n in "$@"; do ARGS+=(--note "$n"); done
exec "$HERE/uplink/publish.sh" \
  --manifest 1pOR_X6yh9BYYkfFBNBd3rGQeO19arHtn \
  --folder 18Jxx1vIHbv7bOhaHovcle7uqsAhXugmz \
  --signer a37e7ca8688b4812af960f601a00f97e2203b6030704011f8821aeed24605d9d \
  --app Graphite --channel stable \
  --apk "$APK" "${ARGS[@]+"${ARGS[@]}"}"
