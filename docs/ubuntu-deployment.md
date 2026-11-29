# Deploy to Ubuntu 24.04

The Ubuntu package must be built on a Linux x64 runner because Electron, the
Copilot runtime, and local Whisper transcription contain native Linux binaries.

## Build the AppImage

1. Push this project to a GitHub repository.
2. Open **Actions** in GitHub.
3. Select **Build Ubuntu AppImage**.
4. Choose **Run workflow**.
5. Download the `spelling-adventure-ubuntu-24.04-x64` artifact when the job
   completes.
6. Verify the download from a terminal:

   ```bash
   sha256sum -c SHA256SUMS
   ```

The artifact contains `Spelling-Adventure-<version>-ubuntu-x64.AppImage`.

## Prepare the child's computer

The GitHub account used for authentication needs an active Copilot subscription.
Install and authenticate the official Copilot CLI once:

```bash
curl -fsSL https://gh.io/copilot-install | bash
export PATH="$HOME/.local/bin:$PATH"
copilot
```

In Copilot CLI, enter `/login` and complete the GitHub device-flow instructions.
The application subsequently uses those credentials from the system keychain.

Install the Ubuntu 24.04 FUSE compatibility package:

```bash
sudo apt update
sudo apt install -y curl espeak-ng libfuse2t64
```

## Install and launch

For a dock icon that automatically installs the newest package from the local
network share and then launches it, place these files beside the AppImage:

- `setup-spelling-adventure.sh`
- `spelling-adventure-update-launch`

Create a private deployment configuration outside the repository:

```bash
mkdir -p "${XDG_CONFIG_HOME:-$HOME/.config}/spelling-adventure"
cat >"${XDG_CONFIG_HOME:-$HOME/.config}/spelling-adventure/deployment.env" <<'EOF'
export SPELLING_ADVENTURE_UPDATE_SHARE_URI='smb://server/share/SpellingAdventure'
export SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT='smb://server/share/SpellingAdventure/Analytics'
EOF
chmod 600 "${XDG_CONFIG_HOME:-$HOME/.config}/spelling-adventure/deployment.env"
```

Replace the example URIs with the family's private network share. Do not commit
`deployment.env`.

The publishing script can also embed these values into the private copy of the
launcher on the update share. If an existing installation receives that launcher
through self-update, its next run writes `deployment.env` with owner-only
permissions before checking for another update. This provides a migration path
from older launchers that contained deployment paths directly.

Run the one-time setup as the child account:

```bash
bash setup-spelling-adventure.sh
```

This adds **Spelling Adventure** to Ubuntu's left dock. Every click checks the
configured private share for the highest available version, verifies `SHA256SUMS`,
retains the prior installed version for recovery, installs the update under the
child's home directory, and launches it. A progress window displays checking,
downloading, verifying, installing, and launching states. Repeated clicks report
that startup is already in progress. If the share is temporarily unavailable, the
currently installed version opens offline. The launcher also refreshes its own
updater script for future improvements.

Before publishing the first AppImage built from sanitized source, publish only the
migration-safe launcher and let each existing laptop run it once:

```powershell
Copy-Item .env.example .env.local
# Edit the ignored .env.local with the private share values.
.\scripts\publish-ubuntu.ps1 -Version '<installed-version>' -LauncherOnly
```

The script retains the prior private launcher as
`spelling-adventure-update-launch.previous` on the update share.

If a migrated laptop reports that no update server is configured, its installed
launcher did not persist the private deployment values. Recreate
`deployment.env` with the private URIs shown above, then replace
`$HOME/.local/bin/spelling-adventure-update-launch` with the rendered launcher
from the private update share. The committed launcher contains placeholders;
only the privately published launcher contains deployment values.

Manual installation remains available:

```bash
mkdir -p "$HOME/Applications"
chmod +x install-ubuntu.sh
./install-ubuntu.sh
```

If FUSE is unavailable, the AppImage can run without mounting:

```bash
"$HOME/Applications/Spelling-Adventure-<version>-ubuntu-x64.AppImage" \
  --appimage-extract-and-run
```

Do not add `--no-sandbox`; the Electron sandbox should remain enabled.

## First use

- Word pronunciation uses `espeak-ng` to generate local WAV audio, which
  Electron plays through Ubuntu's normal PipeWire media path.
- The first spoken-word transcription downloads the local Whisper model. Keep
  the computer online until that finishes.
- Scene narration, analytics, generated images, and saved adventures remain on
  the child's computer.
- Application data is stored under
  `$HOME/.config/Spelling Adventure/`.

## Updating

Download a newer AppImage, make it executable, and replace the old AppImage.
Saved adventures and analytics remain in the application-data directory.

## Backup

Close the application, then copy its data directory:

```bash
cp -a "$HOME/.config/Spelling Adventure" \
  "$HOME/Spelling-Adventure-backup"
```

## Retrieve analytics

The AppImage does not store student data inside itself. By default, Electron places
the application data here:

```text
$HOME/.config/Spelling Adventure/
```

The analytics database is:

```text
$HOME/.config/Spelling Adventure/spelling-adventure.db
```

The agent model configuration is:

```text
$HOME/.config/Spelling Adventure/model-config.json
```

The default is GPT-5.6 Sol, long-context tier, and `low` reasoning effort
(the catalog's fastest supported reasoning mode). Restart the application after
editing this file.

If `XDG_CONFIG_HOME` is configured, replace `$HOME/.config` with its value.

The database uses SQLite WAL mode. Either close Spelling Adventure before copying
the entire application-data directory, or create a consistent live backup:

```bash
sudo apt install -y sqlite3
mkdir -p "$HOME/Spelling-Adventure-export"
sqlite3 "$HOME/.config/Spelling Adventure/spelling-adventure.db" \
  ".backup '$HOME/Spelling-Adventure-export/spelling-adventure.db'"
```

Copy the backup to the parent's computer over SSH:

```bash
scp child-user@child-computer:Spelling-Adventure-export/spelling-adventure.db .
```

Export the main analytics tables as CSV files on the child's computer:

```bash
cd "$HOME/Spelling-Adventure-export"
database="$HOME/.config/Spelling Adventure/spelling-adventure.db"

sqlite3 -header -csv "$database" \
  "SELECT * FROM idea_analyses ORDER BY created_at;" > responses.csv
sqlite3 -header -csv "$database" \
  "SELECT * FROM word_exposures ORDER BY created_at;" > word-exposures.csv
sqlite3 -header -csv "$database" \
  "SELECT * FROM word_interactions ORDER BY created_at;" > word-interactions.csv
sqlite3 -header -csv "$database" \
  "SELECT * FROM spelling_attempts ORDER BY created_at;" > spelling-attempts.csv
```

The database contains student-authored story text and learning activity. Transfer
and store it as private educational data.
