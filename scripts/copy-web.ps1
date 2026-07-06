$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
$release = Join-Path $root "release/html"

if (-not (Test-Path -LiteralPath $dist)) {
  throw "dist folder not found. Run npm run build first."
}

Remove-Item -Recurse -Force -LiteralPath $release -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $release | Out-Null
Copy-Item -Recurse -Force -Path (Join-Path $dist "*") -Destination $release

$guide = Get-ChildItem -LiteralPath $root -File -Filter "*.md" |
  Where-Object { $_.Name -ne "README.md" } |
  Select-Object -First 1
if ($guide) {
  Copy-Item -Force -LiteralPath $guide.FullName -Destination (Join-Path $release $guide.Name)
}

$index = Join-Path $release "index.html"
if (Select-String -Path $index -Pattern 'src="/assets/|href="/assets/' -Quiet) {
  throw "release/html/index.html contains root-absolute asset paths."
}

Write-Host "Web release copied to $release"
