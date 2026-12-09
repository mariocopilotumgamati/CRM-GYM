param([string]$Slug, [string]$Time = '09:00', [switch]$Install)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ($Slug -notmatch '^[a-z0-9][a-z0-9-]{0,62}$') { throw 'Slug inválido.' }
if ($Time -notmatch '^([01][0-9]|2[0-3]):[0-5][0-9]$') { throw 'Hora inválida: HH:mm.' }
$nodePath = (Get-Command node.exe).Source
$taskName = "MASTER GYM - WhatsApp - $Slug"
$arguments = '--conditions=react-server --import tsx "scripts/whatsapp-worker.ts" "{0}"' -f $Slug
$action = New-ScheduledTaskAction -Execute $nodePath -Argument $arguments -WorkingDirectory $projectRoot
$now = Get-Date
$timeParts = $Time.Split(':')
$firstRun = $now.Date.AddHours([int]$timeParts[0]).AddMinutes([int]$timeParts[1])
if ($firstRun -le $now) { $firstRun = $firstRun.AddDays(1) }
$trigger = New-ScheduledTaskTrigger -Once -At $firstRun -RepetitionInterval (New-TimeSpan -Minutes 15) -RepetitionDuration (New-TimeSpan -Days 3650)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
if (-not $Install) {
  Write-Output "Vista previa: worker para $Slug desde $($firstRun.ToString('HH:mm')), cada 15 minutos. No se instala ninguna tarea."
  Write-Output 'Requiere sesión Windows iniciada; envíos reales requieren configuración y ambos interruptores autorizados.'
  exit 0
}
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description "Recordatorios y cola WhatsApp para $Slug; revisión de salida y consentimiento requeridos." -Force | Out-Null
Write-Output "Tarea instalada: $taskName. Revisa el historial y el resultado del worker antes de habilitar envíos reales."
