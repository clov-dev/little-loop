# itch.io에 Little Loop 올리기 (butler)
#   실행: 이 폴더에서  .\itch-upload.ps1
#   처음 한 번은 butler login 이 필요합니다 (브라우저에서 itch.io 승인).
#   little-loop 폴더(index.html · css · js)를 그대로 올립니다. zip을 만들 필요 없음.
#   버전 이름은 js/news.js 의 GAME_VERSION (예: v2.1 -> 2.1)을 씁니다.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$game = Join-Path $root 'little-loop'
$target = 'clov04/little-loop:html5'   # 기존 업로드 채널 (html5)

$news = Get-Content (Join-Path $game 'js\news.js') -Raw -Encoding UTF8
$m = [regex]::Match($news, "GAME_VERSION\s*=\s*'([^']+)'")
$version = if ($m.Success) { $m.Groups[1].Value.TrimStart('v') } else { 'dev' }   # 예: v2.1 -> 2.1

Write-Host "Little Loop $version -> $target"
butler push $game $target --userversion $version
butler status $target
