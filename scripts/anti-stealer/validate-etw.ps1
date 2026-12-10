<#
.SYNOPSIS
  Ensaio real do monitor de acessos ETW do Anti-Stealer, só com dados sintéticos.

.DESCRIPTION
  Corre numa consola PowerShell aberta com "Executar como administrador" (o
  mecanismo suportado pelo Windows para sessões de rastreio do kernel). Não
  altera definições do sistema, não desliga o Microsoft Defender e não toca em
  credenciais reais: cria uma pasta sintética em %TEMP%, observa apenas essa
  pasta e apaga-a no fim.

  Mede: eventos recebidos vs. esperados, executável identificado, eventos
  perdidos, memória e CPU do monitor, e encerramento limpo.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\anti-stealer\validate-etw.ps1 -Readers 200 -SoakSeconds 60
#>
param(
  [int]$Readers = 200,
  [int]$SoakSeconds = 30,
  [string]$Monitor = (Join-Path $PSScriptRoot "..\..\packages\native-engine\build\Release\cybersafe-access-monitor.exe"),
  [string]$OutDir = (Join-Path $PSScriptRoot "..\..\output\anti-stealer-etw"),
  # Só para runners descartáveis de CI: o estado do Defender fica registado em vez de bloquear.
  [switch]$CiRunner,
  # Falha (código 1) se chegarem menos eventos do que esta fração do esperado.
  [double]$MinRatio = 0
)
$ErrorActionPreference = "Stop"

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { Write-Error "Abre o PowerShell com 'Executar como administrador'. O script não pede elevação sozinho." }
$def = Get-MpComputerStatus
if (-not $def.RealTimeProtectionEnabled -and -not $CiRunner) { Write-Error "O Microsoft Defender tem de estar ativo durante o ensaio." }
if (-not (Test-Path $Monitor)) { Write-Error "Monitor não encontrado: $Monitor (corre npm run build:native)." }

New-Item -ItemType Directory -Force $OutDir | Out-Null
$lab = Join-Path $env:TEMP ("cybersafe-etw-lab-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
$cred = Join-Path $lab "synthetic-cred"
New-Item -ItemType Directory -Force $cred | Out-Null
1..20 | ForEach-Object { Set-Content -Path (Join-Path $cred "key_$_.txt") -Value "SYNTHETIC-NOT-A-SECRET-$_" }
$fragment = "\" + (Split-Path $lab -Leaf) + "\synthetic-cred"  # sem barra final: \" seria lido como aspa escapada

$log = Join-Path $OutDir "events.jsonl"
$err = Join-Path $OutDir "stderr.txt"
$proc = Start-Process -FilePath $Monitor -ArgumentList "`"$fragment`"" -RedirectStandardOutput $log -RedirectStandardError $err -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 2

# Leitores curtos em simultâneo (cmd /c type termina em milissegundos).
$sw = [Diagnostics.Stopwatch]::StartNew()
$jobs = 1..$Readers | ForEach-Object { Start-Process cmd.exe -ArgumentList "/c type `"$(Join-Path $cred ("key_" + (($_ % 20) + 1) + ".txt"))`" >NUL" -WindowStyle Hidden -PassThru }
foreach ($j in $jobs) { [void]$j.WaitForExit(10000) }  # Wait-Process falha no pwsh 7 com processos já terminados
# Um leitor mais longo, para provar a identificação com o processo vivo.
Get-Content (Join-Path $cred "key_2.txt") | Out-Null
$burstMs = $sw.ElapsedMilliseconds
$readerPids = @{}; foreach ($j in $jobs) { $readerPids[[int]$j.Id] = $true }

# Estabilidade: leituras espaçadas durante o período de soak.
$end = (Get-Date).AddSeconds($SoakSeconds)
$soakReads = 0
while ((Get-Date) -lt $end) { Get-Content (Join-Path $cred "key_3.txt") | Out-Null; $soakReads++; Start-Sleep -Milliseconds 500 }
Start-Sleep -Seconds 6

$p = Get-Process -Id $proc.Id -ErrorAction SilentlyContinue
$privateMB = if ($p) { [math]::Round($p.PrivateMemorySize64 / 1MB, 2) } else { $null }
$cpuS = if ($p) { [math]::Round($p.TotalProcessorTime.TotalSeconds, 3) } else { $null }
Stop-Process -Id $proc.Id
$proc.WaitForExit(5000) | Out-Null

$lines = Get-Content $log | Where-Object { $_ } | ForEach-Object { try { $_ | ConvertFrom-Json } catch { $null } } | Where-Object { $_ }
$opens = @($lines | Where-Object type -eq "open")
$stats = @($lines | Where-Object type -eq "stats") | Select-Object -Last 1
# Correspondência com o que o ensaio fez, não só a contagem total:
# cada leitor cmd.exe pelo PID, cada ficheiro sintético pelo nome, e o leitor vivo (este PowerShell).
$matchedReaders = @($opens | Where-Object { $readerPids.ContainsKey([int]$_.pid) } | ForEach-Object { [int]$_.pid } | Sort-Object -Unique).Count
$filesSeen = @($opens | ForEach-Object { if ($_.path -match "key_(\d+)\.txt$") { [int]$Matches[1] } } | Sort-Object -Unique).Count
$liveSelf = @($opens | Where-Object { [int]$_.pid -eq $PID -and $_.exe -match "(pwsh|powershell)\.exe$" }).Count
$readerExeOk = @($opens | Where-Object { $readerPids.ContainsKey([int]$_.pid) -and $_.exe } | Where-Object { $_.exe -notmatch "cmd\.exe$" }).Count
$report = [ordered]@{
  generatedAt   = (Get-Date).ToString("o")
  readers       = $Readers
  soakSeconds   = $SoakSeconds
  expectedMin   = $Readers + 1 + $soakReads
  opens         = $opens.Count
  withExe       = @($opens | Where-Object { $_.exe }).Count
  withStart     = @($opens | Where-Object { $_.start -ge 0 }).Count
  exeNames      = $opens | Where-Object { $_.exe } | ForEach-Object { Split-Path $_.exe -Leaf } | Group-Object | ForEach-Object { "$($_.Name)=$($_.Count)" }
  seenByMonitor = $stats.seen
  readersMatched = $matchedReaders
  syntheticFiles = 20
  syntheticFilesSeen = $filesSeen
  liveReaderEvents = $liveSelf
  wrongExeForReader = $readerExeOk
  lost          = $stats.lost
  buffersLost   = $stats.buffersLost
  unavailable   = @($lines | Where-Object type -eq "unavailable").reason
  burstMs       = $burstMs
  monitorPrivateMB = $privateMB
  monitorCpuSeconds = $cpuS
  defenderRealtime = $def.RealTimeProtectionEnabled
}
# Nada de caminhos reais no relatório: só nomes de executáveis e contagens.
$report | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $OutDir "report.json")
$report | ConvertTo-Json -Depth 4
Remove-Item -Recurse -Force $lab
Remove-Item $log -ErrorAction SilentlyContinue
if ($MinRatio -gt 0) {
  if ($report.opens -lt [math]::Floor($report.expectedMin * $MinRatio) -or $report.withExe -eq 0 -or $report.readersMatched -lt [math]::Floor($Readers * $MinRatio) -or $report.syntheticFilesSeen -lt 20 -or $report.liveReaderEvents -eq 0 -or $report.wrongExeForReader -gt 0) {
    if (Test-Path $err) { Write-Host "stderr do monitor:"; Get-Content $err -TotalCount 20 }; Write-Host "ETW: captura insuficiente ($($report.opens) de $($report.expectedMin) esperados; leitores $($report.readersMatched)/$Readers; ficheiros $($report.syntheticFilesSeen)/20; leitor vivo $($report.liveReaderEvents); executável errado $($report.wrongExeForReader))."; exit 1
  }
}  # contém caminhos da pasta sintética apenas, mas não é preciso guardá-lo
