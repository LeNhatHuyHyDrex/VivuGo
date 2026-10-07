<#
.SYNOPSIS
    Read-only Figma frame inventory + PNG export (Windows / PowerShell).

.DESCRIPTION
    Lists the top-level frames of a Figma file and downloads each one as a PNG so the frames
    can be inspected visually during a design audit. Issues GET requests only — it never
    modifies the Figma canvas.

    The token is read from the FIGMA_API_KEY environment variable (User scope by default)
    and is never written to disk or printed.

.PARAMETER FileKey
    The Figma file key: the segment after /design/ in the file URL.

.PARAMETER OutDir
    Directory to write the PNGs into. Created if missing.

.PARAMETER Scale
    PNG export scale. Default 1 (recommended for full-page frames).

.PARAMETER Depth
    Tree depth used for the inventory call. Default 2.

.PARAMETER Max
    Limit the number of frames exported. Default 0 = all.

.EXAMPLE
    .\export_figma_frames.ps1 -FileKey rDNC50BE8vdAhQcPNrAZz9 -OutDir .\docs\figma-assets
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$FileKey,
    [Parameter(Mandatory = $true)][string]$OutDir,
    [double]$Scale = 1,
    [int]$Depth = 2,
    [int]$Max = 0
)

$ErrorActionPreference = 'Stop'

$token = [Environment]::GetEnvironmentVariable("FIGMA_API_KEY", "User")
if (-not $token) { $token = $env:FIGMA_API_KEY }
if (-not $token) {
    throw "FIGMA_API_KEY is not set. Set it first: [Environment]::SetEnvironmentVariable('FIGMA_API_KEY','figd_...','User')"
}

$headers = @{ "X-Figma-Token" = $token }

$me = Invoke-RestMethod -Uri "https://api.figma.com/v1/me" -Headers $headers
Write-Host "authenticated as: $($me.handle)"

if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Path $OutDir -Force | Out-Null }

$meta = Invoke-RestMethod -Uri "https://api.figma.com/v1/files/$FileKey`?depth=$Depth" -Headers $headers
$styleCount = @($meta.styles.PSObject.Properties).Count
$componentCount = @($meta.components.PSObject.Properties).Count
Write-Host "file: $($meta.name)   lastModified: $($meta.lastModified)"
Write-Host "styles: $styleCount   components: $componentCount"
if ($componentCount -eq 0) {
    Write-Host "NOTE: no published components - this design is not implementation-ready yet."
}

$frames = @()
foreach ($page in $meta.document.children) {
    foreach ($node in $page.children) {
        if ($node.type -eq 'FRAME') {
            $frames += [pscustomobject]@{
                id     = $node.id
                name   = $node.name
                width  = [int]$node.absoluteBoundingBox.width
                height = [int]$node.absoluteBoundingBox.height
            }
        }
    }
}
if ($frames.Count -eq 0) { throw "No top-level frames found. Try a larger -Depth." }
if ($Max -gt 0) { $frames = $frames[0..([Math]::Min($Max, $frames.Count) - 1)] }

Write-Host ""
$i = 0
foreach ($f in $frames) {
    $i++
    Write-Host ("{0,3}  {1,-52}  {2,10}  {3}x{4}" -f $i, $f.name, $f.id, $f.width, $f.height)
}

$ids = ($frames | ForEach-Object { $_.id }) -join ','
$escaped = [uri]::EscapeDataString($ids)
$result = Invoke-RestMethod -Uri "https://api.figma.com/v1/images/$FileKey`?ids=$escaped&format=png&scale=$Scale" -Headers $headers

$used = @{}
$downloaded = 0
$i = 0
foreach ($f in $frames) {
    $i++
    $url = $result.images.($f.id)
    if (-not $url) { Write-Warning "no render for $($f.id) ($($f.name))"; continue }

    $slug = ($f.name -replace '[^a-zA-Z0-9]+', '-').Trim('-').ToLower()
    if ($slug.Length -gt 60) { $slug = $slug.Substring(0, 60) }
    if (-not $slug) { $slug = $f.id -replace ':', '-' }

    $base = "{0:D2}-{1}" -f $i, $slug
    $name = "$base.png"
    $n = 2
    while ($used.ContainsKey($name)) { $name = "$base-$n.png"; $n++ }
    $used[$name] = $true

    $dest = Join-Path $OutDir $name
    Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
    $downloaded++
    Write-Host "  saved $name"
}

$inventory = [pscustomobject]@{
    fileKey        = $FileKey
    name           = $meta.name
    lastModified   = $meta.lastModified
    styleCount     = $styleCount
    componentCount = $componentCount
    frames         = $frames
}
$inventory | ConvertTo-Json -Depth 5 | Out-File -FilePath (Join-Path $OutDir '_inventory.json') -Encoding utf8

Write-Host ""
Write-Host "downloaded $downloaded/$($frames.Count) frames to $OutDir"
Write-Host "inventory written to $(Join-Path $OutDir '_inventory.json')"
Write-Host "Next: open the PNGs and assess each frame visually before writing any design recommendation."
