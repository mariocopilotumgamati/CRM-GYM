$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectDirectory

if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -or -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    Write-Host 'Instala Node.js 24 LTS o una versión compatible y vuelve a abrir la terminal.'
    exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $projectDirectory 'node_modules'))) {
    Write-Host 'Faltan dependencias. Ejecuta npm.cmd ci desde la carpeta CRM.'
    exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $projectDirectory '.env'))) {
    Write-Host 'Falta .env. Ejecuta npm.cmd run setup:local o sigue README.md.'
    exit 1
}
& npm.cmd run db:generate
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& npm.cmd run db:status
if ($LASTEXITCODE -ne 0) {
    Write-Host 'La base requiere configuración o migraciones. Consulta README.md antes de continuar.'
    exit $LASTEXITCODE
}
Write-Host 'MASTER GYM: http://localhost:3000. Para detenerlo presiona Ctrl+C.'
& npm.cmd run dev
exit $LASTEXITCODE
