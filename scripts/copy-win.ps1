$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root "release/win"
$target = Join-Path $root "src-tauri/target/release"

Remove-Item -Recurse -Force -LiteralPath $release -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $release | Out-Null

$exe = Get-ChildItem -Path $target -Filter "*.exe" -File -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -like "*yuan-image-compressor*" } |
  Select-Object -First 1
if ($exe) {
  Copy-Item -Force -LiteralPath $exe.FullName -Destination $release
}

$bundles = Join-Path $target "bundle"
if (Test-Path -LiteralPath $bundles) {
  Get-ChildItem -Path $bundles -Recurse -File | Copy-Item -Destination $release -Force
}

$guide = Get-ChildItem -LiteralPath $root -File -Filter "*.md" |
  Where-Object { $_.Name -ne "README.md" } |
  Select-Object -First 1
if ($guide) {
  Copy-Item -Force -LiteralPath $guide.FullName -Destination (Join-Path $release $guide.Name)
}

if (-not (Get-ChildItem -LiteralPath $release -Filter "*.exe" -File -ErrorAction SilentlyContinue)) {
  throw "No Windows EXE was copied into release/win."
}

Write-Host "Windows release copied to $release"
