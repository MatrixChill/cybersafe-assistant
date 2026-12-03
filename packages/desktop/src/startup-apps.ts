import { execFile } from "node:child_process";
import type { StartupApp, StartupSource } from "@cybersafe/shared-types";

/**
 * Startup programs, read and toggled the way Task Manager does it: through the
 * Explorer\StartupApproved values. The Run entry or shortcut itself is never
 * deleted, so turning a program off is always reversible.
 *
 * Only entries of the signed-in user (HKCU Run and the user Startup folder) can
 * be changed. Machine-wide entries need elevation and are listed read-only.
 * Names coming from the renderer are only accepted if a fresh listing contains
 * them, and they reach PowerShell through the environment, never the script.
 */

export interface RawEntry { name: string; data: string }
export interface RawListing {
  hkcuRun: RawEntry[]; hklmRun: RawEntry[]; hklmRun32: RawEntry[];
  userFolder: RawEntry[]; commonFolder: RawEntry[];
  approved: Partial<Record<StartupSource, Record<string, number>>>;
}

const PROTECTED = [/securityhealth/i, /windows defender/i, /msmpeng|msascui/i, /cybersafe/i];

export function isProtected(name: string, command: string): boolean {
  return PROTECTED.some((re) => re.test(name) || re.test(command));
}

export function buildStartupList(raw: RawListing): StartupApp[] {
  const out: StartupApp[] = [];
  const add = (source: StartupSource, entries: RawEntry[] | undefined, userScope: boolean) => {
    for (const { name, data } of Array.isArray(entries) ? entries : []) {
      if (typeof name !== "string" || name === "") continue;
      const first = raw.approved?.[source]?.[name];
      // Odd first byte (0x03, 0x07…) is how Task Manager marks a disabled entry.
      const enabled = typeof first === "number" ? (first & 1) === 0 : true;
      const guarded = isProtected(name, data ?? "");
      out.push({
        id: `${source}:${name}`,
        name,
        command: typeof data === "string" ? data : "",
        source,
        enabled,
        canToggle: userScope && !guarded,
        reason: guarded ? "protected" : userScope ? undefined : "needs-admin",
      });
    }
  };
  add("user-run", raw.hkcuRun, true);
  add("user-folder", raw.userFolder, true);
  add("machine-run", raw.hklmRun, false);
  add("machine-run32", raw.hklmRun32, false);
  add("machine-folder", raw.commonFolder, false);
  return out;
}

const PS_PRELUDE = "$ErrorActionPreference='Stop';[Console]::OutputEncoding=[Text.Encoding]::UTF8;";

const LIST_SCRIPT = PS_PRELUDE + String.raw`
function Vals($p){ $r=@(); if(Test-Path $p){ $k=Get-Item $p; foreach($n in $k.GetValueNames()){ if($n -ne ''){ $r+=[pscustomobject]@{name=$n;data=[string]$k.GetValue($n,$null,'DoNotExpandEnvironmentNames')} } } }; ,$r }
function Files($p){ $r=@(); if(Test-Path -LiteralPath $p){ foreach($f in Get-ChildItem -LiteralPath $p -File -Force){ if($f.Name -ne 'desktop.ini'){ $r+=[pscustomobject]@{name=$f.Name;data=$f.FullName} } } }; ,$r }
function Appr($p){ $h=@{}; if(Test-Path $p){ $k=Get-Item $p; foreach($n in $k.GetValueNames()){ $b=$k.GetValue($n); if($b -is [byte[]] -and $b.Length -gt 0){ $h[$n]=[int]$b[0] } } }; $h }
$sa='\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\'
[pscustomobject]@{
 hkcuRun=(Vals 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run')
 hklmRun=(Vals 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run')
 hklmRun32=(Vals 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run')
 userFolder=(Files ([Environment]::GetFolderPath('Startup')))
 commonFolder=(Files ([Environment]::GetFolderPath('CommonStartup')))
 approved=[pscustomobject]@{
  'user-run'=(Appr ('HKCU:'+$sa+'Run')); 'user-folder'=(Appr ('HKCU:'+$sa+'StartupFolder'))
  'machine-run'=(Appr ('HKLM:'+$sa+'Run')); 'machine-run32'=(Appr ('HKLM:'+$sa+'Run32')); 'machine-folder'=(Appr ('HKLM:'+$sa+'StartupFolder'))
 }
} | ConvertTo-Json -Depth 5 -Compress`;

const TOGGLE_SCRIPT = PS_PRELUDE + String.raw`
$name=$env:CS_STARTUP_NAME; $kind=$env:CS_STARTUP_KIND; $enable=$env:CS_STARTUP_ENABLE -eq '1'
if([string]::IsNullOrEmpty($name)){ throw 'missing name' }
if($kind -eq 'user-run'){ $leaf='Run' } elseif($kind -eq 'user-folder'){ $leaf='StartupFolder' } else { throw 'scope not allowed' }
$p='HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\'+$leaf
if(-not (Test-Path $p)){ New-Item -Path $p -Force | Out-Null }
$b=New-Object byte[] 12
if($enable){ $b[0]=2 } else { $b[0]=3; [Array]::Copy([BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc()),0,$b,4,8) }
Set-ItemProperty -Path $p -Name $name -Value $b -Type Binary
[int]((Get-Item $p).GetValue($name)[0])`;

export type PsRunner = (script: string, env?: Record<string, string>) => Promise<string>;

export const runPowerShell: PsRunner = (script, env) => new Promise((resolve, reject) => {
  execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
    { windowsHide: true, timeout: 20_000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, ...env } },
    (err, stdout) => (err ? reject(err) : resolve(String(stdout))));
});

export async function listStartupApps(run: PsRunner = runPowerShell): Promise<StartupApp[]> {
  const parsed = JSON.parse((await run(LIST_SCRIPT)).trim() || "{}");
  const arr = (v: unknown): RawEntry[] => (Array.isArray(v) ? v : v && typeof v === "object" ? [v as RawEntry] : []);
  return buildStartupList({
    hkcuRun: arr(parsed.hkcuRun), hklmRun: arr(parsed.hklmRun), hklmRun32: arr(parsed.hklmRun32),
    userFolder: arr(parsed.userFolder), commonFolder: arr(parsed.commonFolder),
    approved: parsed.approved ?? {},
  });
}

/** Toggles one entry after re-reading the list; refuses anything not currently listed as toggleable. */
export async function setStartupEnabled(id: unknown, enable: boolean, run: PsRunner = runPowerShell): Promise<{ before: StartupApp; after: StartupApp }> {
  if (typeof id !== "string") throw new Error("Programa de arranque inválido.");
  const before = (await listStartupApps(run)).find((a) => a.id === id);
  if (!before) throw new Error("Este programa já não está na lista de arranque.");
  if (!before.canToggle) throw new Error("Este programa não pode ser alterado pelo CyberSafe.");
  if (before.enabled === enable) return { before, after: before };
  const out = (await run(TOGGLE_SCRIPT, { CS_STARTUP_NAME: before.name, CS_STARTUP_KIND: before.source, CS_STARTUP_ENABLE: enable ? "1" : "0" })).trim();
  const first = Number.parseInt(out.split(/\r?\n/).at(-1) ?? "", 10);
  if (!Number.isFinite(first) || ((first & 1) === 0) !== enable) throw new Error("O Windows não confirmou a alteração.");
  return { before, after: { ...before, enabled: enable } };
}
