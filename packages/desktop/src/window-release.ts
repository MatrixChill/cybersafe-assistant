import type { ResourceControllerState } from "@cybersafe/shared-types";

/**
 * How long a hidden window keeps its renderer before it is released.
 * Closing the window only hides it; the renderer and its GPU surfaces stay in
 * memory. After this delay the window is destroyed and recreated on demand.
 * Protection runs in the service, so nothing stops while the window is gone.
 */
export const HIDDEN_RELEASE_MS: Record<ResourceControllerState["level"], number> = {
  normal: 10 * 60_000,
  reduced: 2 * 60_000,
  minimal: 30_000,
};

export function hiddenReleaseDelayMs(level: ResourceControllerState["level"] | null | undefined): number {
  return HIDDEN_RELEASE_MS[level ?? "normal"] ?? HIDDEN_RELEASE_MS.normal;
}

export function hiddenReleaseRemainingMs(level: ResourceControllerState["level"], elapsedMs: number): number {
  return Math.max(0, hiddenReleaseDelayMs(level) - elapsedMs);
}

/** An earlier deadline stays armed until the same window is shown again. */
export function hiddenReleaseLevel(
  level: ResourceControllerState["level"],
  armed?: ResourceControllerState["level"],
): ResourceControllerState["level"] {
  return armed && hiddenReleaseDelayMs(armed) <= hiddenReleaseDelayMs(level) ? armed : level;
}

/** Release only a hidden, idle window: never while quitting or while a modal waits for an answer. */
export function shouldReleaseHiddenWindow(s: { visible: boolean; minimized: boolean; quitting: boolean; awaitingRenderer: boolean }): boolean {
  return !s.visible && !s.minimized && !s.quitting && !s.awaitingRenderer;
}
