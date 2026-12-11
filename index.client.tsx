import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { KanbanScreen } from "./client/kanban-screen";
import { KanbanSettingsScreen } from "./client/settings-screen";
import { KanbanWorkspaceBadge } from "./client/workspace-badge";

function KanbanSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="PanelsTopLeft"
      label="Kanban"
      active={currentScreen?.screenId === "board"}
      onPress={() => openScreen({ screenId: "board" })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  client.addScreen({
    id: "board",
    title: "Kanban",
    Component: KanbanScreen,
  });

  client.addSidebarHeaderItem({
    id: "board",
    title: "Kanban",
    Component: KanbanSidebarItem,
  });

  client.addSettingsScreen({ id: "settings", title: "Kanban", icon: "PanelsTopLeft", Component: KanbanSettingsScreen });


  client.addWorkspaceRowBadgeItem?.({
    id: "kanban",
    title: "Kanban",
    icon: "PanelsTopLeft",
    Component: KanbanWorkspaceBadge,
  });

  client.addCommandCenterItem({
    id: "open-kanban",
    title: "Abrir Kanban",
    icon: "PanelsTopLeft",
    keywords: ["kanban", "board", "tasks", "tarefas", "sessões"],
    context: "global",
    onSelect({ openScreen }) {
      openScreen({ screenId: "board" });
    },
  });

  // Botão "Voltar ao Kanban" no cabeçalho de cada workspace (a API só permite o lado direito).
  const backButtons = new Map<string, { remove(): void }>();
  const addBackButton = (workspaceId: string) => {
    if (backButtons.has(workspaceId)) return;
    backButtons.set(
      workspaceId,
      client.addHeaderButton({
        id: `back-to-kanban-${workspaceId}`,
        workspaceId,
        button: {
          title: "Voltar ao Kanban",
          icon: "ArrowLeft",
          label: "Kanban",
          behavior: {
            kind: "action",
            onPress() {
              client.openScreen({ screenId: "board" });
            },
          },
        },
      }),
    );
  };

  let stopped = false;
  void (async () => {
    let cursor: string | undefined;
    do {
      const result = await client.paseo.workspaces.list({ page: { limit: 200, cursor } });
      if (stopped) return;
      for (const workspace of result.entries) addBackButton(workspace.id);
      cursor = result.pageInfo.hasMore ? (result.pageInfo.nextCursor ?? undefined) : undefined;
    } while (cursor);
  })().catch((error) => console.error("[paseo-kanban] falha ao listar workspaces", error));

  const unsubscribe = client.paseo.workspaces.subscribe((update) => {
    if (update.kind === "upsert") addBackButton(update.workspace.id);
  });

  return () => {
    stopped = true;
    unsubscribe();
    for (const button of backButtons.values()) button.remove();
    backButtons.clear();
  };
}
