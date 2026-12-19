#!/bin/sh
# Installs Skiftplan from this folder for the current user (no root needed).
#   ./install.sh            install to ~/.local
#   ./install.sh --remove   uninstall
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
PREFIX=${XDG_DATA_HOME:-$HOME/.local/share}
APPDIR=$PREFIX/skiftplan
BINDIR=$HOME/.local/bin
DESKTOP=$PREFIX/applications/skiftplan.desktop
ICON=$PREFIX/icons/hicolor/256x256/apps/skiftplan.png

if [ "${1:-}" = "--remove" ]; then
  rm -rf "$APPDIR" "$BINDIR/skiftplan" "$DESKTOP" "$ICON"
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$PREFIX/applications" || true
  echo "Skiftplan er fjernet. Dataene dine ligger igjen i ~/.config/Skiftplan."
  exit 0
fi

rm -rf "$APPDIR"
mkdir -p "$APPDIR" "$BINDIR" "$(dirname "$DESKTOP")" "$(dirname "$ICON")"
cp -a "$HERE/app/." "$APPDIR/"
cp "$HERE/skiftplan.png" "$ICON"
ln -sf "$APPDIR/skiftplan" "$BINDIR/skiftplan"

# Electron's sandbox helper needs root to be setuid. Without that, fall back to
# --no-sandbox only on systems that block unprivileged user namespaces.
SANDBOX_FLAG=""
if ! unshare --user true 2>/dev/null; then SANDBOX_FLAG=" --no-sandbox"; fi

sed -e "s|@EXEC@|$APPDIR/skiftplan$SANDBOX_FLAG|" -e "s|@ICON@|skiftplan|" "$HERE/skiftplan.desktop" > "$DESKTOP"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$PREFIX/applications" || true

echo "Skiftplan er installert. Start fra menyen eller med: skiftplan"
case ":$PATH:" in *":$BINDIR:"*) ;; *) echo "Tips: legg $BINDIR til PATH for å starte fra terminalen." ;; esac
