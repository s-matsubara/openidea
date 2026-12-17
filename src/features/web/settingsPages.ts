import { lazyComponent } from "@/ui";
import { registerSettingsPage } from "@/workbench/contributions";

export function activateSettingsPages(): () => void {
  return registerSettingsPage({
    id: "tools.browsers",
    title: "Browsers",
    group: "Tools",
    component: lazyComponent(() => import("./BrowserSettings").then((m) => m.BrowserSettings)),
    keywords: ["Dia", "Safari", "Chrome", "Open In"],
  });
}
