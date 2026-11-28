#!/usr/bin/env bash
set -euo pipefail

file_name="Spelling-Adventure-0.3.5-ubuntu-x64.AppImage"
script_directory="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source_file="$script_directory/$file_name"
downloads_file="$HOME/Downloads/$file_name"
install_directory="$HOME/Applications"
installed_file="$install_directory/$file_name"
extracted_directory="$install_directory/SpellingAdventure"
staging_directory="$install_directory/SpellingAdventure.new"
log_file="$HOME/spelling-adventure-launch.log"

mkdir -p "$install_directory"

if [[ -f "$source_file" ]]; then
  cp "$source_file" "$installed_file"
elif [[ -f "$downloads_file" ]]; then
  mv "$downloads_file" "$installed_file"
elif [[ ! -f "$installed_file" ]]; then
  printf 'ERROR: Could not find %s beside this script, in Downloads, or in Applications.\n' "$file_name" >&2
  exit 1
fi

chmod +x "$installed_file"

cd "$install_directory"
rm -rf "$staging_directory" "$install_directory/squashfs-root"
"$installed_file" --appimage-extract >/dev/null
mv "$install_directory/squashfs-root" "$staging_directory"

chmod +x "$staging_directory/AppRun" "$staging_directory/spellingadventure"
find "$staging_directory" -type f \
  \( -name copilot-runtime -o -name rg -o -name tgrep \) \
  -exec chmod +x {} +

rm -rf "$extracted_directory"
mv "$staging_directory" "$extracted_directory"

"$extracted_directory/AppRun" >"$log_file" 2>&1 &
app_pid=$!
sleep 8

if kill -0 "$app_pid" 2>/dev/null; then
  printf 'APP_RUNNING pid=%s\n' "$app_pid"
  printf 'Log file: %s\n' "$log_file"
else
  set +e
  wait "$app_pid"
  exit_code=$?
  set -e
  printf 'APP_EXITED code=%s\n' "$exit_code"
  printf '%s\n' '--- launch log ---'
  cat "$log_file"
  exit "$exit_code"
fi
