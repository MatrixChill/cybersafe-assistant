import { useCallback, useEffect, useRef, useState } from "react";
import { linhasDasDefinicoes, type LinhaDefinicoes } from "./definitionsStatusPresentation";

/** Reutiliza a leitura independente do serviço e ignora respostas já ultrapassadas. */
export function useDefinitionsStatus() {
  const [lines, setLines] = useState<LinhaDefinicoes[] | null>(null);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const api = globalThis.window?.electronAPI;
    if (!api?.getDefinitionsStatus) return [];
    const generation = ++request.current;
    let updated: LinhaDefinicoes[] = [];
    try { updated = linhasDasDefinicoes(await api.getDefinitionsStatus()); } catch { /* falta de leitura */ }
    if (generation === request.current) setLines(updated.length ? updated : null);
    return updated;
  }, []);

  useEffect(() => {
    void refresh();
    const unbind = globalThis.window?.electronAPI?.onSecurityEvent?.(({ type, data }) => {
      if (type !== "engine.health" || !data || typeof data !== "object") return;
      if ("definitionsChanged" in data && data.definitionsChanged === true) void refresh();
    });
    return () => { request.current++; unbind?.(); };
  }, [refresh]);

  return { lines, refresh };
}
