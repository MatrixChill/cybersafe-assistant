import type { ReactNode } from "react";

export default function MatrixContextExplanation({ children }: { children: ReactNode }) {
  return (
    <details className="rounded-lg border border-border p-3 text-sm">
      <summary className="cursor-pointer rounded-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyber-cyan">
        Explicar com o MATRIX
      </summary>
      <div className="mt-2 space-y-1 text-muted-foreground">
        {children}
        <p className="text-xs">Explicação local. Não envia dados para a Internet.</p>
      </div>
    </details>
  );
}
