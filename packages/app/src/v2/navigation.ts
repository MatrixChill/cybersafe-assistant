import {
  LayoutDashboard,
  AlertTriangle,
  FileSearch,
  Activity,
  Zap,
  
  
  
  FileBarChart,
  
  ListTodo,
  Monitor,
  Wrench,
  Settings2,
  Network,
} from "lucide-react"
import { canUserAccess, FEATURES, type FeatureAccessUser, type FeatureKey } from "../lib/featureControl";
import type { appMessages } from "../lib/appMessages";

export type Page = "dashboard" | "pccenter" | "threats" | "quarantine" | "scanner" | "monitor" | "simulator" | "reports" | "taskmanager" | "otimizar" | "settings" | "business";
export const navGroups: { id: keyof typeof appMessages["pt-PT"]["navigationGroups"]; items: { id: Page; icon: typeof LayoutDashboard; feature: FeatureKey; proOnly: boolean; iconSize?: number; iconStrokeWidth?: number }[] }[] = [
  {
    id: "dashboard",
    items: [
      { id: "dashboard", icon: LayoutDashboard, feature: FEATURES.DASHBOARD_BASIC, proOnly: false },
    ],
  },
  {
    id: "security",
    items: [
      { id: "scanner", icon: FileSearch, feature: FEATURES.SCANNER, proOnly: false },
      // A Quarentena passou a aba dentro de Ameaças: "Deteções" e "Quarentena"
      // são dois factos separados do mesmo domínio, não duas páginas do menu.
      // A rota "quarantine" continua a existir em App.tsx para os deep links
      // antigos (tray incluído) — cai na aba certa.
      { id: "threats", icon: AlertTriangle, feature: FEATURES.THREATS, proOnly: false },
      // A página abre como "Monitor em Tempo Real". Id interno inalterado ("monitor"),
      // rota/deep link e storage inalterados (comportamento, nome de rota e chaves
      // de estado ficam onde estão). Só o rótulo do menu sai do ecrã.
      { id: "monitor", icon: Activity, feature: FEATURES.MONITOR_BASIC, proOnly: false },
    ],
  },
  {
    id: "computer",
    items: [
      { id: "pccenter", icon: Monitor, feature: FEATURES.DASHBOARD_BASIC, proOnly: false },
      { id: "taskmanager", icon: ListTodo, feature: FEATURES.MONITOR_BASIC, proOnly: false },
    ],
  },
  {
    id: "tools",
    items: [
      { id: "otimizar", icon: Wrench, feature: FEATURES.DASHBOARD_BASIC, proOnly: false },
      // Raio ligeiramente maior/traco mais firme (pedido do utilizador: "parece pequeno").
      // Mesma arte Zap; o alvo de clique continua a ser o <button> inteiro.
      { id: "simulator", icon: Zap, feature: FEATURES.SIMULATOR, proOnly: false, iconSize: 20, iconStrokeWidth: 1.85 },
    ],
  },
  {
    id: "settings",
    items: [
      { id: "settings", icon: Settings2, feature: FEATURES.DASHBOARD_BASIC, proOnly: false },
    ],
  },
  {
    id: "experimental",
    items: [
      { id: "business", icon: Network, feature: FEATURES.BUSINESS_SECURITY_CENTER, proOnly: true },
      // Sem placa «PRO»: Relatórios deixou de depender do plano (é isolamento de
      // conta, `featureControl.canAccess`),
      // não há neste produto nenhum caminho para comprar `pro`/`premium`. Uma placa de tier
      // seria anunciar uma venda que não existe. A placa BUSINESS do item de cima descreve
      // a conta, não um preço, e fica.
      { id: "reports", icon: FileBarChart, feature: FEATURES.REPORTS, proOnly: false },
    ],
  },
];

export function visibleNavigation(user?: FeatureAccessUser | null) {
  return navGroups.map(group => ({
    ...group, items: group.items.filter(item => canUserAccess(item.feature, user)),
  })).filter(group => group.items.length > 0);
}




