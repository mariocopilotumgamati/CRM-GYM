param([string]$Time = '23:00', [switch]$Cloud, [switch]$Install)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ($Time -notmatch '^([01][0-9]|2[0-3]):[0-5][0-9]$') { throw 'Hora inválida: HH:mm.' }
$nodePath = (Get-Command node.exe).Source
$scriptPath = Join-Path $projectRoot 'node_modules/tsx/dist/cli.mjs'
$backupPath = Join-Path $projectRoot 'scripts/secure-backup.ts'
$action = New-ScheduledTaskAction -Execute $nodePath -Argument ('"{0}" "{1}"' -f $scriptPath, $backupPath) -WorkingDirectory $projectRoot
$taskName = 'MASTER GYM - Respaldo cifrado'
if ($Cloud) {
  $action = New-ScheduledTaskAction -Execute $nodePath -Argument ('"{0}" "{1}" cloud' -f $scriptPath, $backupPath) -WorkingDirectory $projectRoot
  $taskName = 'MASTER GYM - Respaldo cifrado (nube)'
}
$trigger = New-ScheduledTaskTrigger -Daily -At $Time
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew
if (-not $Install) { Write-Output "Vista previa: respaldo diario $Time, usuario actual, solo con sesión iniciada. Usa -Install después de configurar la clave y segunda copia."; exit 0 }
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Respaldo cifrado; resultado en backups/status.json o backups/cloud/status.json; requiere sesión Windows iniciada.' -Force | Out-Null
Write-Output 'Tarea instalada. Comprueba una ejecución manual y el historial del Programador de tareas.'
