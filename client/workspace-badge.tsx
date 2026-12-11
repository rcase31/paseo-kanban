import { type PluginWorkspaceRowBadgeItemProps, useRpc } from "@getpaseo/plugin/client";
import { WorkspaceRowBadge } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { boardGetRpc } from "../shared/kanban";

/** Ícone na linha do workspace na sidebar quando ele está vinculado a alguma task do Kanban. */
export function KanbanWorkspaceBadge({ host, workspaceId }: PluginWorkspaceRowBadgeItemProps) {
  const fetchBoard = useRpc(boardGetRpc);
  // Mesma chave da tela do Kanban: com ela aberta, as linhas atualizam na hora; fechada, a cada 10 s.
  const { data: board } = useQuery({
    queryKey: ["paseo-kanban", host.id, "board"],
    queryFn: () => fetchBoard({}),
    refetchInterval: 10_000,
  });
  const titles = (board?.tasks ?? [])
    .filter((task) =>
      task.workspaces.some(
        (link) => link.id === workspaceId && (link.hostId === null || link.hostId === host.id),
      ),
    )
    .map((task) => task.title);
  if (titles.length === 0) return null;
  return (
    <WorkspaceRowBadge
      icon="PanelsTopLeft"
      tone="info"
      accessibilityLabel={`No Kanban: ${titles.join(", ")}`}
    />
  );
}
