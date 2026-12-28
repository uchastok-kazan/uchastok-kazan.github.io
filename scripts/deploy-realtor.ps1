param(
  [string]$Repo = "zemlya-kazan/zemlya-kazan.github.io",
  [string]$PublicUrl = "https://zemlya-kazan.github.io/"
)

$ErrorActionPreference = "Stop"
$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir

Write-Host "1. Building realtor white-label edition for $PublicUrl ..."
$env:VITE_PUBLIC_URL = $PublicUrl
npm run build:realtor
if ($LASTEXITCODE -ne 0) { throw "Realtor build failed" }

$DistDir = Join-Path $ProjectDir "dist-realtor"
New-Item -ItemType File -Force -Path (Join-Path $DistDir ".nojekyll") | Out-Null

$StageDir = Join-Path $env:TEMP "realtor-pages-stage"
if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
New-Item -ItemType Directory -Force -Path $StageDir | Out-Null

Write-Host "2. Preparing clean static-only commit (no owner contacts or source history)..."
Copy-Item -Path (Join-Path $DistDir "*") -Destination $StageDir -Recurse -Force
Copy-Item -Path (Join-Path $DistDir ".nojekyll") -Destination $StageDir -Force

Set-Location $StageDir
git init -b main
git config user.name "zemlya-kazan-bot"
git config user.email "bot@zemlya-kazan.local"
git add -A
git commit -m "deploy: publish white-label realtor catalog"
git remote add origin "https://github.com/$Repo.git"
git config http.postBuffer 524288000
git config http.version HTTP/1.1

Write-Host "3. Pushing clean static build to $Repo ..."
git push --force origin main
if ($LASTEXITCODE -ne 0) { throw "Realtor push failed" }

Set-Location $ProjectDir
Remove-Item -Recurse -Force $StageDir
Write-Host "Done! Deployed to $PublicUrl"
