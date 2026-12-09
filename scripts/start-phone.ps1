param([string] $Ip, [int] $Port = 3000)
# Arranca el sistema con HTTPS local para probarlo desde un teléfono en la misma red Wi-Fi.
# No cambia .env: APP_URL se define solo para este proceso. El certificado es propio (el teléfono mostrará una advertencia).
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)

if (-not $Ip) {
    $Ip = (Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
        Select-Object -First 1).IPv4Address.IPAddress
}
if (-not $Ip) { Write-Host 'No se detectó la IP de tu red. Ejecuta: npm.cmd run dev:phone -- -Ip 192.168.X.X'; exit 1 }

$openssl = (Get-Command openssl.exe -ErrorAction SilentlyContinue).Source
if (-not $openssl) { $openssl = @('C:\Program Files\Git\usr\bin\openssl.exe', 'C:\Program Files\Git\mingw64\bin\openssl.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1 }
if (-not $openssl) { Write-Host 'Se necesita openssl (viene con Git for Windows).'; exit 1 }

$dir = Join-Path (Get-Location) '.certs'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$key = Join-Path $dir 'phone-key.pem'; $crt = Join-Path $dir 'phone-cert.pem'; $stamp = Join-Path $dir 'phone-ip.txt'
if (-not ((Test-Path $crt) -and (Test-Path $stamp) -and ((Get-Content $stamp -Raw).Trim() -eq $Ip))) {
    $ErrorActionPreference = 'Continue'  # openssl escribe su progreso en stderr
    & $openssl req -x509 -newkey rsa:2048 -nodes -days 365 -keyout $key -out $crt -subj '/CN=MASTER GYM local' -addext "subjectAltName=IP:$Ip,DNS:localhost,IP:127.0.0.1" 2>&1 | Out-Null
    $ErrorActionPreference = 'Stop'
    if ($LASTEXITCODE -ne 0) { Write-Host 'No se pudo crear el certificado.'; exit 1 }
    Set-Content -LiteralPath $stamp -Value $Ip
}

$env:APP_URL = "https://${Ip}:$Port"
$env:DEV_PHONE_HOST = $Ip
Write-Host "Abre en el teléfono: $($env:APP_URL)"
Write-Host 'Primera vez: acepta la advertencia del certificado (Avanzado > Continuar). Solo en tu red privada. Ctrl+C para detener.'
& npx.cmd next dev --hostname 0.0.0.0 --port $Port --experimental-https --experimental-https-key $key --experimental-https-cert $crt
