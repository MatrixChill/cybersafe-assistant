import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const query = promisify(execFile);

export function automaticDefinitionsConsent(output: string): boolean {
  return /^\s*AutomaticDefinitions[\t ]+REG_DWORD[\t ]+0x1[\t ]*\r?$/im.test(output);
}

export async function readSetupDefinitionConsent(systemRoot: string | undefined): Promise<boolean> {
  if (!systemRoot || !path.win32.isAbsolute(systemRoot)) return false;
  try {
    const { stdout } = await query(
      path.win32.join(systemRoot, "System32", "reg.exe"),
      ["query", "HKCU\\Software\\CyberSafe Assistant\\Privacy\\com.cybersafe.assistant", "/v", "AutomaticDefinitions"],
      { timeout: 1500, maxBuffer: 4096, windowsHide: true },
    );
    return automaticDefinitionsConsent(stdout);
  } catch {
    return false;
  }
}
