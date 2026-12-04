/** Minimum patched releases for the Linux scanner and persistent daemon. */
export function supportedLinuxClamavVersion(version: string): boolean {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!parts) return false;
  const [major, minor, patch] = parts.slice(1).map(Number);
  return major > 1 || (major === 1 && (minor > 5 || (minor === 5 && patch >= 5) || (minor === 4 && patch >= 7)));
}
