param([switch] $DatabaseOnly)
$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
$environmentPath = Join-Path $projectDirectory '.env'

if ((Test-Path -LiteralPath $environmentPath) -and -not $DatabaseOnly) {
    Write-Host 'Ya existe .env. Se conserva sin cambios; edítalo localmente si necesitas actualizarlo.'
    exit 0
}

function Read-LocalSecret([string] $Prompt, [int] $MinimumLength) {
    while ($true) {
        $secureValue = Read-Host -Prompt $Prompt -AsSecureString
        $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureValue)
        try {
            $plainValue = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer)
        } finally {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer)
            $secureValue.Dispose()
        }
        if ($plainValue.Length -ge $MinimumLength -and $plainValue.Length -le 128 -and $plainValue -notmatch '[\r\n]') {
            return $plainValue
        }
        Write-Host "Usa entre $MinimumLength y 128 caracteres, sin saltos de línea."
    }
}

function ConvertTo-DotEnvValue([string] $Value) {
    # Choose an absent quote delimiter so dotenv preserves the exact password.
    if (-not $Value.Contains("'")) { return "'" + $Value + "'" }
    $backtick = [string][char]96
    if (-not $Value.Contains($backtick)) { return $backtick + $Value + $backtick }
    if (-not $Value.Contains('"') -and $Value -notmatch '\\[nr]') { return '"' + $Value + '"' }
    throw 'Esta combinación de comillas requiere configurar .env manualmente; no se escribió ningún archivo.'
}

try {
    if ($DatabaseOnly) {
        $existingContent = [IO.File]::ReadAllText($environmentPath)
        $databaseLine = [regex]::new('(?m)^DATABASE_URL=[^\r\n]*')
        if ($databaseLine.Matches($existingContent).Count -ne 1) { throw 'Revisa DATABASE_URL.' }
        $postgresPassword = Read-LocalSecret 'Contrasena ACTUAL de PostgreSQL para umg (no la de ADMIN del CRM)' 1
        $encodedPassword = [Uri]::EscapeDataString($postgresPassword)
        $replacement = "DATABASE_URL='postgresql://umg:${encodedPassword}@localhost:5432/mastergym?schema=public'"
        $updatedContent = $databaseLine.Replace($existingContent, [System.Text.RegularExpressions.MatchEvaluator]{ param($match) $replacement })
        if ([IO.File]::ReadAllText($environmentPath) -cne $existingContent) { throw 'El archivo cambio durante la captura.' }
        [IO.File]::WriteAllText($environmentPath, $updatedContent, (New-Object Text.UTF8Encoding($false)))
        Write-Host 'Conexion actualizada; ADMIN y STAFF conservan sus valores. Verifica con npm.cmd run db:setup.'
        exit 0
    }
    Write-Host 'Configurar MASTER GYM en localhost. Las contraseñas no se muestran en pantalla.'
    $postgresPassword = Read-LocalSecret 'Contraseña PostgreSQL del usuario umg' 1
    $adminPassword = Read-LocalSecret 'Nueva contraseña ADMIN (mínimo 12 caracteres)' 12
    $adminValue = ConvertTo-DotEnvValue $adminPassword
    $staffValue = "''"
    $createStaff = Read-Host '¿Crear también el usuario STAFF de recepción? [s/N]'
    if ($createStaff -match '^[sS]$') {
        $staffPassword = Read-LocalSecret 'Nueva contraseña STAFF (mínimo 12 caracteres)' 12
        $staffValue = ConvertTo-DotEnvValue $staffPassword
    }
    $encodedPassword = [Uri]::EscapeDataString($postgresPassword)
    $lines = @(
        '# Configuración local privada. No compartir ni agregar a Git.'
        "DATABASE_URL='postgresql://umg:${encodedPassword}@localhost:5432/mastergym?schema=public'"
        "APP_URL='http://localhost:3000'"
        "GYM_SLUG='master-gym'"
        "GYM_NAME='MASTER GYM'"
        "SEED_ADMIN_EMAIL='admin@mastergym.local'"
        "SEED_ADMIN_PASSWORD=$adminValue"
        "SEED_STAFF_EMAIL='recepcion@mastergym.local'"
        "SEED_STAFF_PASSWORD=$staffValue"
        "TEST_DATABASE_URL=''"
    )
    # CreateNew prevents overwriting a file created while the prompts were open.
    $stream = [IO.File]::Open($environmentPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try {
        $writer = New-Object IO.StreamWriter($stream, (New-Object Text.UTF8Encoding($false)))
        try { $writer.WriteLine(($lines -join [Environment]::NewLine)) } finally { $writer.Dispose() }
    } finally { $stream.Dispose() }
    Write-Host '.env creado. Ejecuta npm.cmd run db:setup, npm.cmd run db:migrate y npm.cmd run db:seed.'
} catch {
    Write-Host 'No se pudo crear .env. Revisa si ya existe y utiliza .env.example para la configuración manual.'
    exit 1
} finally {
    $postgresPassword = $null
    $adminPassword = $null
    $staffPassword = $null
    $encodedPassword = $null
    $adminValue = $null
    $staffValue = $null
    $lines = $null
    $existingContent = $null
    $updatedContent = $null
    $replacement = $null
}
