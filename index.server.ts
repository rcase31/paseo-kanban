import type { PluginServerContext } from "@getpaseo/plugin/server";
import { KanbanStore } from "./server/store";
import {
  boardBackgroundRpc,
  boardGetRpc,
  boardWatchSubscription,
  columnCreateRpc,
  columnDeleteRpc,
  columnUpdateRpc,
  taskCreateRpc,
  taskDeleteRpc,
  taskUpdateRpc,
} from "./shared/kanban";
import { kanbanSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  const store = new KanbanStore();
  server.registerSettings(kanbanSettings);

  server.handle(boardGetRpc, () => store.getBoard());
  server.handle(boardBackgroundRpc, (input) => store.setBackground(input));
  server.handle(taskCreateRpc, (input) => store.createTask(input));
  server.handle(taskUpdateRpc, (input) => store.updateTask(input));
  server.handle(taskDeleteRpc, (input) => store.deleteTask(input));
  server.handle(columnCreateRpc, (input) => store.createColumn(input));
  server.handle(columnUpdateRpc, (input) => store.updateColumn(input));
  server.handle(columnDeleteRpc, (input) => store.deleteColumn(input));

  // Só dispara para workspaces/agentes deste daemon; os de outros hosts ficam vinculados até serem removidos à mão.
  server.addHook("workspace.archive.after", async ({ workspace }) => {
    await store.unlinkArchived("workspace", workspace.id);
  });
  server.addHook("agent.archive.after", async ({ agent }) => {
    await store.unlinkArchived("agent", agent.id);
  });

  server.handle(boardWatchSubscription, async (_input, { push, signal }) => {
    const initial = await store.getBoard();
    if (signal.aborted) return;
    await push(initial);

    await new Promise<void>((resolve) => {
      const unsubscribe = store.subscribe((board) => {
        if (signal.aborted) return;
        void push(board);
      });

      const onAbort = () => {
        unsubscribe();
        resolve();
      };

      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    });
  });

  return () => {};
}
