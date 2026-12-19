#!/bin/sh
# Wraps the unpacked electron-builder output in tar.gz files with install.sh.
set -eu
cd "$(dirname "$0")/../.."
VERSION=$(node -p "require('./package.json').version")
for pair in "linux-unpacked:x64" "linux-arm64-unpacked:arm64"; do
  src=dist/${pair%%:*}
  arch=${pair##*:}
  [ -d "$src" ] || continue
  name=skiftplan-$VERSION-linux-$arch
  stage=dist/.stage/$name
  rm -rf "$stage" && mkdir -p "$stage"
  cp -a "$src" "$stage/app"
  cp packaging/linux/install.sh packaging/linux/skiftplan.desktop "$stage/"
  cp src/renderer/icon.png "$stage/skiftplan.png"
  tar -C dist/.stage -czf "dist/$name.tar.gz" "$name"
  echo "dist/$name.tar.gz"
done
rm -rf dist/.stage

# electron-builder names the x64 pacman package "x64"; Arch calls it x86_64.
for f in dist/*-x64.pkg.tar.zst; do [ -e "$f" ] && mv "$f" "${f%-x64.pkg.tar.zst}-x86_64.pkg.tar.zst"; done
