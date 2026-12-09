# Download the raw data and build the app's data files.  Run from the repo root:
#   powershell -ExecutionPolicy Bypass -File tools\setup.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$raw = Join-Path $root '.cache\raw'
New-Item -ItemType Directory -Force $raw | Out-Null
function Get-File($url, $out) {
  if (Test-Path $out) { Write-Host "have $(Split-Path -Leaf $out)"; return }
  Write-Host "downloading $(Split-Path -Leaf $out)"
  Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing
}
Get-File 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv' (Join-Path $raw 'hyg.csv')
Get-File 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/december/world.topo.bathy.200412.3x5400x2700.jpg' (Join-Path $raw 'bmng_dec_5400.jpg')
Get-File 'https://astrogeology.usgs.gov/ckan/dataset/db948a2d-4d6a-4775-a0d3-12613d36f9e7/resource/d24d5ef3-abc5-42ee-ac7c-4c3261106327/download/moon_lro_lroc-wac_mosaic_global_1024.jpg' (Join-Path $raw 'moon_1024.jpg')
python -I (Join-Path $root 'tools\build_data.py') $raw (Join-Path $root 'web')
