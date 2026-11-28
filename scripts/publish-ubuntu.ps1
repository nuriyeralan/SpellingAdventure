param(
    [Parameter(Mandatory = $true)]
    [string]$Version,

    [string]$Destination = $env:SPELLING_ADVENTURE_PUBLISH_DESTINATION,

    [string]$MigrationDestination = ''
)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($Destination)) {
    throw 'Provide -Destination or set SPELLING_ADVENTURE_PUBLISH_DESTINATION.'
}
$repository = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $repository 'dist'
$appName = "Spelling-Adventure-$Version-ubuntu-x64.AppImage"
$files = @(
    $appName,
    'SHA256SUMS',
    'setup-spelling-adventure.sh',
    'spelling-adventure-update-launch'
)

$directories = @($Destination)
if (-not [string]::IsNullOrWhiteSpace($MigrationDestination)) {
    $directories += $MigrationDestination
}

foreach ($directory in $directories) {
    if (-not (Test-Path -LiteralPath $directory)) {
        New-Item -ItemType Directory -Path $directory | Out-Null
    }

    foreach ($oldAppImage in Get-ChildItem -LiteralPath $directory -Filter 'Spelling-Adventure-*-ubuntu-x64.AppImage') {
        if ($oldAppImage.Name -ne $appName) {
            Remove-Item -LiteralPath $oldAppImage.FullName -Force
        }
    }

    foreach ($file in $files) {
        Copy-Item -LiteralPath (Join-Path $dist $file) -Destination (Join-Path $directory $file) -Force
    }

    $sourceHash = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $dist $appName)).Hash
    $publishedHash = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $directory $appName)).Hash
    if ($sourceHash -ne $publishedHash) {
        throw "Hash mismatch after publishing to $directory"
    }
}

Write-Output "Published $appName to $Destination"
if (-not [string]::IsNullOrWhiteSpace($MigrationDestination)) {
    Write-Output "Published migration bridge to $MigrationDestination"
}
