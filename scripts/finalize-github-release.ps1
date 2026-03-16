param(
    [string]$Repo = "koodfandan/xianyu-buyer-cli",
    [string]$Description = "Windows-first CLI for Xianyu buyers to find, assess, and track second-hand phone listings.",
    [string]$Tag = "v0.1.0",
    [string]$ReleaseNotes = "RELEASE_NOTES_v0.1.0.md",
    [string[]]$Topics = @("xianyu", "cli", "buyer", "second-hand", "alerts")
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$notesPath = Join-Path $repoRoot $ReleaseNotes

if (-not (Test-Path $notesPath)) {
    throw "Release notes not found: $notesPath"
}

Push-Location $repoRoot
try {
    & gh auth status *> $null
    if ($LASTEXITCODE -ne 0) {
        throw "gh is not authenticated. Run 'gh auth login' first."
    }

    $editArgs = @(
        "repo", "edit", $Repo,
        "--description", $Description
    )

    foreach ($topic in $Topics) {
        $editArgs += @("--add-topic", $topic)
    }

    & gh @editArgs
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to update repository metadata."
    }

    & gh release view $Tag --repo $Repo *> $null
    if ($LASTEXITCODE -eq 0) {
        & gh release edit $Tag --repo $Repo --title $Tag --notes-file $notesPath
    }
    else {
        & gh release create $Tag --repo $Repo --title $Tag --notes-file $notesPath
    }

    if ($LASTEXITCODE -ne 0) {
        throw "Failed to create or update release $Tag."
    }

    Write-Output "finalized:$Repo@$Tag"
}
finally {
    Pop-Location
}
