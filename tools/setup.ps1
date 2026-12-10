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
New-Item -ItemType Directory -Force (Join-Path $raw 'jmdc'), (Join-Path $raw 'sdo') | Out-Null
Get-File 'https://jmdc.jmmc.fr/' (Join-Path $raw 'jmdc\jmdc.html')
# the Sun as SDO saw it today; delete .cache\raw\sdo to fetch a newer one
$sdo = Join-Path $raw 'sdo\latest_4096_HMII.jpg'
if (-not (Test-Path $sdo)) {
  $r = Invoke-WebRequest -Uri 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_4096_HMII.jpg' -OutFile $sdo -UseBasicParsing -PassThru
  "Last-Modified: $($r.Headers['Last-Modified'])" | Set-Content -Encoding ascii (Join-Path $raw 'sdo\h_latest_4096_HMII.jpg.txt')
}
python -I (Join-Path $root 'tools\build_data.py') $raw (Join-Path $root 'web')
# planet and moon maps, Saturn's rings, moon orbits (JPL Horizons)
$maps = Join-Path $raw 'maps'; New-Item -ItemType Directory -Force (Join-Path $maps 'nasa3d'), (Join-Path $maps 'pj') | Out-Null
$n3d = 'Mars','Pluto','Jupiter - Io (A)','Jupiter - Europa','Jupiter - Ganymede','Jupiter - Callisto','Mars - Phobos','Mars - Deimos','Saturn - Mimas','Saturn - Enceladus','Saturn - Tethys','Saturn - Dione','Saturn - Rhea','Saturn - Iapetus','Uranus - Miranda','Uranus - Ariel','Uranus - Umbriel','Uranus - Titania','Uranus - Oberon','Neptune - Triton','Pluto - Charon'
foreach ($d in $n3d) { Get-File ('https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/' + [uri]::EscapeDataString("Images and Textures/$d/$d.jpg").Replace('%2F', '/')) (Join-Path $maps "nasa3d\$d.jpg") }
$pj = 'https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia'
Get-File "$pj/pia07/pia07782/PIA07782.jpg" (Join-Path $maps 'pj\PIA07782.jpg')
Get-File "$pj/pia12/pia12397/PIA12397.jpg" (Join-Path $maps 'pj\PIA12397.jpg')
Get-File "$pj/pia11/pia11142/PIA11142.jpg" (Join-Path $maps 'pj\PIA11142.jpg')
$earthTex = Join-Path (Split-Path -Parent $root) 'Earth\web\tex'
python -I (Join-Path $root 'tools\build_worlds.py') $raw (Join-Path $root 'web') --earth-tex $earthTex
# the galaxy layer: clusters, Cepheids, masers, pulsars, black holes
python -I (Join-Path $root 'tools\fetch_galaxy.py') (Join-Path $raw 'galaxy')
tar -xzf (Join-Path $raw 'galaxy\psrcat_pkg.tar.gz') -C (Join-Path $raw 'galaxy')
python -I (Join-Path $root 'tools\build_galaxy.py') (Join-Path $raw 'galaxy') (Join-Path $root 'web')
# Gaia DR3 stars brighter than G = 12 (about 3 million; the download takes about an hour)
python -I (Join-Path $root 'tools\fetch_gaia.py') (Join-Path $raw 'gaia\slices') --workers 6
python -I (Join-Path $root 'tools\build_gaia.py') (Join-Path $raw 'gaia\slices') (Join-Path $raw 'hyg.csv') (Join-Path $root 'web')
# the stars of the Large and Small Magellanic Clouds (about 550,000; each query takes 10-60 minutes on GAVO)
$mc = Join-Path $raw 'mc'; New-Item -ItemType Directory -Force $mc | Out-Null
python -I (Join-Path $root 'tools\tap_async.py') (Join-Path $root 'tools\data\lmc.adql') (Join-Path $mc 'lmc.csv')
python -I (Join-Path $root 'tools\tap_async.py') (Join-Path $root 'tools\data\smc.adql') (Join-Path $mc 'smc.csv')
python -I (Join-Path $root 'tools\build_mc.py') $mc (Join-Path $root 'web')
