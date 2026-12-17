<#
.SYNOPSIS
Uploads the CyberGo installer and portable build to VirusTotal.

.DESCRIPTION
Shared by the release workflow and the manual VirusTotal scan workflow so the
upload logic has one home. Reads the API key from VIRUSTOTAL_API_KEY and looks
for the two executables in -Directory.

Without the key the script prints a message and exits cleanly, so a release
without the secret still publishes. Pass -RequireKey to fail instead, and
-FailOnError to fail when any upload fails (the release workflow warns only).
#>
param(
  [string]$Directory = "./staging",
  [switch]$RequireKey,
  [switch]$FailOnError
)

$ErrorActionPreference = "Stop"

$files = @(
  (Get-ChildItem -Path $Directory -Filter "CyberGo.Setup.*.exe" | Select-Object -First 1)
  (Get-ChildItem -Path $Directory -Filter "CyberGo-Portable-*.exe" | Select-Object -First 1)
) | Where-Object { $_ }
if ($files.Count -lt 2) {
  throw "Installer and portable executables are required in $Directory"
}
foreach ($file in $files) { Write-Host "Build: $($file.Name)" }

$apiKey = $env:VIRUSTOTAL_API_KEY
if (-not $apiKey) {
  if ($RequireKey) {
    throw "VIRUSTOTAL_API_KEY secret not found"
  }
  Write-Host "VIRUSTOTAL_API_KEY secret not found; skipping the upload. The SHA256 checksums still ship in SHA256SUMS.txt."
  exit 0
}

function Upload-VirusTotal($filePath, $apiKey) {
  $item = Get-Item $filePath
  $sizeMb = [Math]::Round($item.Length / 1MB, 2)
  Write-Host "Uploading $filePath ($sizeMb MB) to VirusTotal..."
  $headers = @{ "x-apikey" = $apiKey }
  $url = "https://www.virustotal.com/api/v3/files"

  if ($item.Length -gt 30MB) {
    Write-Host "File exceeds 30MB ($sizeMb MB), requesting dedicated large-file upload endpoint from VirusTotal..."
    $urlResp = Invoke-RestMethod -Uri "https://www.virustotal.com/api/v3/files/upload_url" -Method Get -Headers $headers -TimeoutSec 60
    $url = $urlResp.data
    Write-Host "Using dedicated endpoint: $url"
  }

  & curl.exe -s -S --fail -X POST -H "x-apikey: $apiKey" -F "file=@$filePath" "$url" | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw "Upload failed for $filePath"
  }
  Write-Host "Upload successful."
}

$failed = @()
foreach ($file in $files) {
  try {
    Upload-VirusTotal $file.FullName $apiKey
  } catch {
    $failed += $file.Name
    Write-Warning "VirusTotal upload warning for $($file.Name): $_"
  }
}

if ($failed.Count -gt 0 -and $FailOnError) {
  throw "VirusTotal upload failed for: $($failed -join ', ')"
}
