param([int] $Port = 3000)
# Prueba desde cualquier teléfono con un túnel HTTPS temporal de Cloudflare (trycloudflare.com).
# Mientras esté abierto, cualquiera con la URL llega a la pantalla de inicio de sesión. No cambia .env.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$exe = Join-Path $env:USERPROFILE 'cloudflared-bin\cloudflared.exe'
if (-not (Test-Path $exe)) { Write-Host "Falta $exe (cloudflared)."; exit 1 }

$log = Join-Path $env:TEMP 'mastergym-tunnel.log'
Remove-Item $log -ErrorAction SilentlyContinue
$tunnel = Start-Process -FilePath $exe -ArgumentList 'tunnel', '--no-autoupdate', '--url', "http://localhost:$Port", '--logfile', $log -PassThru -WindowStyle Hidden
try {
    $url = $null
    for ($i = 0; $i -lt 120 -and -not $url; $i++) {
        Start-Sleep -Milliseconds 750
        if (Test-Path $log) { $m = [regex]::Match((Get-Content $log -Raw -ErrorAction SilentlyContinue), 'https://[a-z0-9-]+\.trycloudflare\.com'); if ($m.Success) { $url = $m.Value } }
    }
    if (-not $url) { Write-Host 'No se obtuvo la URL del túnel.'; exit 1 }
    $env:APP_URL = $url
    $env:DEV_PHONE_HOST = ([uri]$url).Host
    Write-Host "Abre en el iPhone: $url"
    Write-Host 'Es temporal y pública mientras esta ventana siga abierta. Ctrl+C detiene el servidor y el túnel.'
    & npx.cmd next dev --hostname localhost --port $Port
} finally {
    if ($tunnel -and -not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
}
