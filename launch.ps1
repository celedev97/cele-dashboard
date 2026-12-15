# Build se serve (sorgenti piu' recenti di out/ o out/ mancante), poi avvia l'app senza console.
$root = $PSScriptRoot
Set-Location $root
$bundle = Join-Path $root 'out\main\index.js'
$srcNewest = Get-ChildItem -Recurse -File src, package.json, electron.vite.config.ts | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not (Test-Path (Join-Path $root 'node_modules'))) { npm install --silent }
if (-not (Test-Path $bundle) -or $srcNewest.LastWriteTime -gt (Get-Item $bundle).LastWriteTime) { npm run build --silent }
Start-Process -FilePath (Join-Path $root 'node_modules\electron\dist\electron.exe') -ArgumentList '.' -WorkingDirectory $root
