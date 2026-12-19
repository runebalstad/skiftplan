{
  description = "Skiftplan – skiftkalender for skiftarbeidere";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forAll = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = forAll (pkgs: {
        default = pkgs.callPackage ./packaging/nix/package.nix { };
        skiftplan = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
      });

      apps = forAll (pkgs: {
        default = {
          type = "app";
          program = "${self.packages.${pkgs.stdenv.hostPlatform.system}.default}/bin/skiftplan";
        };
      });

      overlays.default = final: prev: {
        skiftplan = final.callPackage ./packaging/nix/package.nix { };
      };
    };
}
