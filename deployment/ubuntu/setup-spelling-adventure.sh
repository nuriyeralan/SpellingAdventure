#!/usr/bin/env bash
set -euo pipefail

script_directory="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
bin_directory="$HOME/.local/bin"
applications_directory="$HOME/.local/share/applications"
icons_directory="$HOME/.local/share/icons/hicolor/scalable/apps"
launcher="$bin_directory/spelling-adventure-update-launch"
desktop_file="$applications_directory/spelling-adventure.desktop"
icon_file="$icons_directory/spelling-adventure.svg"

mkdir -p "$bin_directory" "$applications_directory" "$icons_directory"
if ! command -v espeak-ng >/dev/null 2>&1; then
  notify-send --app-name="Spelling Adventure" "Spelling Adventure" \
    "Speech support is missing. Ask a grown-up to install espeak-ng." \
    2>/dev/null || true
fi
cp "$script_directory/spelling-adventure-update-launch" "$launcher"
chmod +x "$launcher"

cat >"$icon_file" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="26" fill="#25334b"/>
  <path d="M25 35c18-7 31-4 39 5v59c-8-9-21-12-39-5z" fill="#fff5df"/>
  <path d="M103 35c-18-7-31-4-39 5v59c8-9 21-12 39-5z" fill="#f3c274"/>
  <path d="M64 40v59" stroke="#d2763f" stroke-width="5"/>
  <path d="m88 21 3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff"/>
</svg>
SVG

cat >"$desktop_file" <<EOF
[Desktop Entry]
Type=Application
Name=Spelling Adventure
Comment=Update and launch Spelling Adventure
Exec=$launcher
Icon=spelling-adventure
Terminal=false
Categories=Education;Game;
StartupNotify=true
StartupWMClass=Spelling Adventure
EOF

chmod +x "$desktop_file"
update-desktop-database "$applications_directory" 2>/dev/null || true
gtk-update-icon-cache "$HOME/.local/share/icons/hicolor" 2>/dev/null || true

favorites="$(gsettings get org.gnome.shell favorite-apps)"
if [[ "$favorites" != *"'spelling-adventure.desktop'"* ]]; then
  without_bracket="${favorites%]}"
  if [[ "$without_bracket" == "[" ]]; then
    updated="['spelling-adventure.desktop']"
  else
    updated="$without_bracket, 'spelling-adventure.desktop']"
  fi
  gsettings set org.gnome.shell favorite-apps "$updated"
fi

"$launcher"
