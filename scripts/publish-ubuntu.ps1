param(
    [Parameter(Mandatory = $true)]
    [string]$Version,

    [string]$Destination = '',

    [string]$MigrationDestination = '',

    [switch]$LauncherOnly
)

$ErrorActionPreference = 'Stop'
$repository = Split-Path -Parent $PSScriptRoot
$localEnvironmentPath = Join-Path $repository '.env.local'
if (Test-Path -LiteralPath $localEnvironmentPath) {
    foreach ($line in Get-Content -LiteralPath $localEnvironmentPath) {
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith('#')) {
            continue
        }
        if ($trimmed -notmatch '^([A-Z][A-Z0-9_]*)=(.*)$') {
            throw "Invalid entry in $localEnvironmentPath`: $line"
        }
        Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2]
    }
}

if ([string]::IsNullOrWhiteSpace($Destination)) {
    $Destination = $env:SPELLING_ADVENTURE_PUBLISH_DESTINATION
}
if ([string]::IsNullOrWhiteSpace($Destination)) {
    throw 'Provide -Destination or configure SPELLING_ADVENTURE_PUBLISH_DESTINATION.'
}
if ([string]::IsNullOrWhiteSpace($env:SPELLING_ADVENTURE_UPDATE_SHARE_URI)) {
    throw 'Configure SPELLING_ADVENTURE_UPDATE_SHARE_URI before publishing.'
}
if ([string]::IsNullOrWhiteSpace($env:SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT)) {
    throw 'Configure SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT before publishing.'
}

$dist = Join-Path $repository 'dist'
$appName = "Spelling-Adventure-$Version-ubuntu-x64.AppImage"
$setupSource = Join-Path $repository 'deployment\ubuntu\setup-spelling-adventure.sh'
$launcherSource = Join-Path $repository 'deployment\ubuntu\spelling-adventure-update-launch'
$launcherTemplate = Get-Content -Raw -LiteralPath $launcherSource

function ConvertTo-ShellSingleQuoted([string]$Value) {
    return "'" + $Value.Replace("'", "'`"`"'`"`'") + "'"
}

$renderedLauncher = $launcherTemplate
$renderedLauncher = $renderedLauncher.Replace(
    '__SPELLING_ADVENTURE_UPDATE_SHARE_URI__',
    (ConvertTo-ShellSingleQuoted $env:SPELLING_ADVENTURE_UPDATE_SHARE_URI)
)
$renderedLauncher = $renderedLauncher.Replace(
    '__SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT__',
    (ConvertTo-ShellSingleQuoted $env:SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT)
)
if (
    $renderedLauncher.Contains('__SPELLING_ADVENTURE_UPDATE_SHARE_URI__') -or
    $renderedLauncher.Contains('__SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT__')
) {
    throw 'Rendered launcher still contains unresolved deployment placeholders.'
}
if (
    -not $renderedLauncher.Contains($env:SPELLING_ADVENTURE_UPDATE_SHARE_URI) -or
    -not $renderedLauncher.Contains($env:SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT)
) {
    throw 'Rendered launcher does not contain the configured deployment values.'
}
if (
    $renderedLauncher.Contains(
        "`"`$embedded_update_share_uri`" == $(ConvertTo-ShellSingleQuoted $env:SPELLING_ADVENTURE_UPDATE_SHARE_URI)"
    ) -or
    $renderedLauncher.Contains(
        "`"`$embedded_analytics_smb_root`" == $(ConvertTo-ShellSingleQuoted $env:SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT)"
    )
) {
    throw 'Rendered launcher would clear its embedded deployment values.'
}

$directories = @($Destination)
if (-not [string]::IsNullOrWhiteSpace($MigrationDestination)) {
    $directories += $MigrationDestination
}

foreach ($directory in $directories) {
    if (-not (Test-Path -LiteralPath $directory)) {
        New-Item -ItemType Directory -Path $directory | Out-Null
    }

    if (-not $LauncherOnly) {
        $sourceAppImage = Join-Path $dist $appName
        $publishedAppImage = Join-Path $directory $appName
        $stagedAppImage = "$publishedAppImage.upload"
        $stagedChecksum = Join-Path $directory 'SHA256SUMS.upload'
        Remove-Item -LiteralPath $stagedAppImage, $stagedChecksum -Force -ErrorAction SilentlyContinue
        try {
            Copy-Item -LiteralPath $sourceAppImage -Destination $stagedAppImage -Force
            $sourceHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $sourceAppImage).Hash
            $publishedHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $stagedAppImage).Hash
            if ($sourceHash -ne $publishedHash) {
                throw "Hash mismatch after staging for $directory"
            }
            Copy-Item -LiteralPath (Join-Path $dist 'SHA256SUMS') -Destination $stagedChecksum -Force
            Move-Item -LiteralPath $stagedAppImage -Destination $publishedAppImage -Force
            Move-Item -LiteralPath $stagedChecksum -Destination (Join-Path $directory 'SHA256SUMS') -Force

            foreach ($oldAppImage in Get-ChildItem -LiteralPath $directory -Filter 'Spelling-Adventure-*-ubuntu-x64.AppImage') {
                if ($oldAppImage.Name -ne $appName) {
                    Remove-Item -LiteralPath $oldAppImage.FullName -Force
                }
            }
        } finally {
            Remove-Item -LiteralPath $stagedAppImage, $stagedChecksum -Force -ErrorAction SilentlyContinue
        }
    }

    Copy-Item -LiteralPath $setupSource -Destination (Join-Path $directory 'setup-spelling-adventure.sh') -Force
    $publishedLauncher = Join-Path $directory 'spelling-adventure-update-launch'
    if (Test-Path -LiteralPath $publishedLauncher) {
        Copy-Item -LiteralPath $publishedLauncher -Destination "$publishedLauncher.previous" -Force
    }
    [System.IO.File]::WriteAllText(
        $publishedLauncher,
        $renderedLauncher,
        [System.Text.UTF8Encoding]::new($false)
    )

}

if ($LauncherOnly) {
    Write-Output "Published migration-safe launcher to $Destination"
} else {
    Write-Output "Published $appName to $Destination"
}
if (-not [string]::IsNullOrWhiteSpace($MigrationDestination)) {
    Write-Output "Published migration bridge to $MigrationDestination"
}
