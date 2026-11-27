# Publica la PWA (dist/pwa) en la rama gh-pages del repo, que es la que sirve GitHub Pages.
# La rama main guarda el código; gh-pages solo la app compilada.
#
#   npm run pwa
#   powershell -File tools/publish-pwa.ps1
#
# Requiere GitHub CLI con sesión iniciada (gh auth login). No necesita git: usa la API.
param([string]$Src = 'dist\pwa', [string]$Owner = 'fabianluna08', [string]$Repo = 'tlapixqui', [string]$Branch = 'gh-pages')
$ErrorActionPreference = 'Continue'  # los 404 esperados de gh no deben cortar; Invoke-Gh lanza en errores reales
$gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
if (-not $gh) { $gh = "$env:ProgramFiles\GitHub CLI\gh.exe" }
if (-not (Test-Path (Join-Path $Src 'index.html'))) { throw "No existe $Src. Corre primero: npm run pwa" }
$tmp = Join-Path $env:TEMP 'tlx-publish'; New-Item -ItemType Directory -Force $tmp | Out-Null

function Invoke-Gh([string]$method, [string]$path, $body) {
  $f = Join-Path $tmp 'body.json'
  [IO.File]::WriteAllText($f, ($body | ConvertTo-Json -Depth 20 -Compress), (New-Object Text.UTF8Encoding $false))
  $out = & $gh api -X $method $path --input $f
  if ($LASTEXITCODE -ne 0) { throw "gh api $method $path falló" }
  return ($out | ConvertFrom-Json)
}

$ref = & $gh api "repos/$Owner/$Repo/git/ref/heads/$Branch" 2>$null | ConvertFrom-Json
if (-not $ref) { throw "No existe la rama $Branch en $Owner/$Repo" }
$parent = $ref.object.sha

$entries = @()
foreach ($f in Get-ChildItem $Src -Recurse -File) {
  $rel = $f.FullName.Substring((Resolve-Path $Src).Path.Length + 1).Replace('\', '/')
  $blob = Invoke-Gh POST "repos/$Owner/$Repo/git/blobs" @{ content = [Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName)); encoding = 'base64' }
  $entries += @{ path = $rel; mode = '100644'; type = 'blob'; sha = $blob.sha }
  Write-Output "  subido $rel"
}
$nj = Invoke-Gh POST "repos/$Owner/$Repo/git/blobs" @{ content = ''; encoding = 'utf-8' }
$entries += @{ path = '.nojekyll'; mode = '100644'; type = 'blob'; sha = $nj.sha }
$readme = "# Tlapixqui · PWA publicada`n`nEsta rama solo contiene la app compilada que sirve GitHub Pages: https://$Owner.github.io/$Repo/`n`nEl código fuente está en la rama main. Licencia: ver LICENSE en main.`n"
$rb = Invoke-Gh POST "repos/$Owner/$Repo/git/blobs" @{ content = $readme; encoding = 'utf-8' }
$entries += @{ path = 'README.md'; mode = '100644'; type = 'blob'; sha = $rb.sha }

$tree = Invoke-Gh POST "repos/$Owner/$Repo/git/trees" @{ tree = $entries }
$commit = Invoke-Gh POST "repos/$Owner/$Repo/git/commits" @{ message = 'Publica la PWA'; tree = $tree.sha; parents = @($parent) }
Invoke-Gh PATCH "repos/$Owner/$Repo/git/refs/heads/$Branch" @{ sha = $commit.sha } | Out-Null
& $gh api -X POST "repos/$Owner/$Repo/pages/builds" --silent 2>$null
Remove-Item -Recurse -Force $tmp
Write-Output "Publicado: https://$Owner.github.io/$Repo/ (commit $($commit.sha.Substring(0,7)) en $Branch)"
