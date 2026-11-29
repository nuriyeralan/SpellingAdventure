param(
    [Parameter(Mandatory = $true)]
    [string]$Version,

    [string]$Destination = ''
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

$fileName = "Spelling Adventure Setup $Version.exe"
$source = Join-Path (Join-Path $repository 'dist') $fileName
if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
    throw "Windows installer was not found at '$source'."
}
if (-not (Test-Path -LiteralPath $Destination)) {
    New-Item -ItemType Directory -Path $Destination | Out-Null
}

$published = Join-Path $Destination $fileName
$staged = "$published.upload"
Remove-Item -LiteralPath $staged -Force -ErrorAction SilentlyContinue
try {
    Copy-Item -LiteralPath $source -Destination $staged -Force
    $sourceHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $source).Hash
    $stagedHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $staged).Hash
    if ($sourceHash -ne $stagedHash) {
        throw "Hash mismatch after staging '$fileName'."
    }

    Move-Item -LiteralPath $staged -Destination $published -Force
    Set-Content `
        -LiteralPath "$published.sha256" `
        -Value "$sourceHash  $fileName" `
        -Encoding ascii

    foreach (
        $oldInstaller in
        Get-ChildItem -LiteralPath $Destination -File |
            Where-Object {
                $_.Name -match '^Spelling Adventure Setup .+\.exe(?:\.sha256)?$' -and
                $_.Name -notin @($fileName, "$fileName.sha256")
            }
    ) {
        Remove-Item -LiteralPath $oldInstaller.FullName -Force
    }
} finally {
    Remove-Item -LiteralPath $staged -Force -ErrorAction SilentlyContinue
}

Write-Output "Published $fileName to $Destination and removed superseded Windows installers."
