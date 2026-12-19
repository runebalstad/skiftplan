{
  lib,
  stdenvNoCC,
  electron,
  makeWrapper,
  copyDesktopItems,
  makeDesktopItem,
}:

stdenvNoCC.mkDerivation {
  pname = "skiftplan";
  version = (lib.importJSON ../../package.json).version;

  src = lib.fileset.toSource {
    root = ../..;
    fileset = lib.fileset.unions [
      ../../src
      ../../package.json
      ../../LICENSE
    ];
  };

  nativeBuildInputs = [
    makeWrapper
    copyDesktopItems
  ];

  dontBuild = true;

  installPhase = ''
    runHook preInstall
    mkdir -p $out/share/skiftplan
    cp -r src package.json $out/share/skiftplan/
    install -Dm644 src/renderer/icon.png $out/share/icons/hicolor/256x256/apps/skiftplan.png
    makeWrapper ${lib.getExe electron} $out/bin/skiftplan \
      --add-flags $out/share/skiftplan \
      --add-flags "\''${NIXOS_OZONE_WL:+\''${WAYLAND_DISPLAY:+--ozone-platform-hint=auto}}"
    runHook postInstall
  '';

  desktopItems = [
    (makeDesktopItem {
      name = "skiftplan";
      exec = "skiftplan %U";
      icon = "skiftplan";
      desktopName = "Skiftplan";
      genericName = "Skiftkalender";
      comment = "Se hvilket skift du går";
      categories = [ "Office" "Calendar" ];
      keywords = [ "skift" "turnus" "vakt" "kalender" "shift" "calendar" ];
      startupWMClass = "Skiftplan";
    })
  ];

  meta = {
    description = "Skiftkalender for skiftarbeidere";
    license = with lib.licenses; [ mit ofl ];
    platforms = lib.platforms.linux;
    mainProgram = "skiftplan";
  };
}
