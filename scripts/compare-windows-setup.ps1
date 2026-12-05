[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$FirstSetup,
    [Parameter(Mandatory)][string]$SecondSetup,
    [Parameter(Mandatory)][string]$EvidenceDirectory
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$resolve7zip = 'require("7zip-bin").path7za'
Push-Location -LiteralPath $root
try {
    $sevenZip = & node -p $resolve7zip
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $sevenZip -PathType Leaf)) {
        throw '7-Zip fixado no lockfile indisponível.'
    }
} finally {
    Pop-Location
}

$directory = New-Item -ItemType Directory -Path $EvidenceDirectory
function Read-BuildEvidence([string]$SetupPath, [string]$Lane) {
    $setup = Get-Item -LiteralPath $SetupPath
    if ($setup.PSIsContainer -or $setup.Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw 'O instalador tem de ser um ficheiro regular.'
    }
    if ((Get-AuthenticodeSignature -LiteralPath $setup.FullName).Status -ne 'NotSigned') {
        throw 'A comparação de reprodutibilidade exige dois Setups sem Authenticode.'
    }
    $outerHash = (Get-FileHash -LiteralPath $setup.FullName).Hash.ToLowerInvariant()
    $listing = & $sevenZip l -slt -ba $setup.FullName
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao ler o inventário NSIS.' }

    $paths = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($line in $listing) {
        if (!$line.StartsWith('Path = ', [StringComparison]::Ordinal)) { continue }
        $entry = $line.Substring(7).Replace('\', '/')
        if ([string]::IsNullOrWhiteSpace($entry) -or $entry.StartsWith('/') -or
            $entry.Contains(':') -or $entry -match '(^|/)\.{1,2}(/|$)' -or !$paths.Add($entry)) {
            throw 'O inventário NSIS contém um caminho inseguro ou duplicado.'
        }
    }
    if (!$paths.Contains('resources/app.asar') -or !$paths.Contains('CyberSafe Assistant.exe')) {
        throw 'O instalador não contém o payload CyberSafe esperado.'
    }

    $extracted = New-Item -ItemType Directory -Path (Join-Path $directory.FullName $Lane)
    $log = & $sevenZip x -y "-o$($extracted.FullName)" $setup.FullName
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao extrair o payload NSIS.' }
    $log | Set-Content -LiteralPath (Join-Path $directory.FullName "$Lane-7zip.log")
    $files = [Collections.Generic.Dictionary[string, object]]::new([StringComparer]::Ordinal)
    foreach ($item in Get-ChildItem -LiteralPath $extracted.FullName -Recurse -Force) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'O payload contém um ponto de reanálise.'
        }
        if ($item.PSIsContainer) { continue }
        $key = [IO.Path]::GetRelativePath($extracted.FullName, $item.FullName).Replace('\', '/')
        $files.Add($key, [ordered]@{
            bytes = $item.Length
            sha256 = (Get-FileHash -LiteralPath $item.FullName).Hash.ToLowerInvariant()
        })
    }
    if (!$files.ContainsKey('resources/app.asar') -or !$files.ContainsKey('CyberSafe Assistant.exe')) {
        throw 'O payload extraído está incompleto.'
    }
    if ((Get-FileHash -LiteralPath $setup.FullName).Hash.ToLowerInvariant() -cne $outerHash) {
        throw 'O Setup mudou durante a verificação.'
    }
    return [ordered]@{
        setup = $setup.Name
        bytes = $setup.Length
        version = $setup.VersionInfo.ProductVersion
        sha256 = $outerHash
        files = $files
    }
}

$first = Read-BuildEvidence $FirstSetup 'first'
$second = Read-BuildEvidence $SecondSetup 'second'
$keys = [Collections.Generic.SortedSet[string]]::new([StringComparer]::Ordinal)
$keys.UnionWith($first.files.Keys)
$keys.UnionWith($second.files.Keys)
$changes = foreach ($key in $keys) {
    if (!$first.files.ContainsKey($key)) { @{ path = $key; change = 'added' }; continue }
    if (!$second.files.ContainsKey($key)) { @{ path = $key; change = 'removed' }; continue }
    if ($first.files[$key].sha256 -cne $second.files[$key].sha256) {
        @{ path = $key; change = 'different'; firstSha256 = $first.files[$key].sha256; secondSha256 = $second.files[$key].sha256 }
    }
}
$report = [ordered]@{
    setupIdentical = $first.sha256 -ceq $second.sha256
    payloadIdentical = @($changes | Where-Object { $null -ne $_ }).Count -eq 0
    payloadDifferences = @($changes | Where-Object { $null -ne $_ })
    first = $first
    second = $second
}
$report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $directory.FullName 'comparison.json') -Encoding utf8NoBOM
if (!$report.setupIdentical -or !$report.payloadIdentical) {
    throw 'Setups divergentes. Consultar comparison.json.'
}
Write-Output 'Setups sem assinatura e payloads idênticos por SHA-256.'
