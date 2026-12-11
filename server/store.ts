import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { RpcInput } from "@getpaseo/plugin";
import {
  KanbanBoardSchema,
  type KanbanBoard,
  type KanbanColumn,
  type KanbanLink,
  type KanbanTask,
  linkKey,
  type boardBackgroundRpc,
  type columnCreateRpc,
  type columnDeleteRpc,
  type columnUpdateRpc,
  type taskCreateRpc,
  type taskDeleteRpc,
  type taskUpdateRpc,
} from "../shared/kanban";

const STATE_DIR = join(
  process.env.PASEO_HOME ?? join(homedir(), ".paseo"),
  "plugin-data",
  "paseo-kanban",
);
const BOARD_FILE = join(STATE_DIR, "board.json");

type BoardListener = (board: KanbanBoard) => void;

function createDefaultBoard(): KanbanBoard {
  return {
    version: 1,
    background: "none",
    columns: [
      { id: "todo", title: "A fazer", order: 0, color: null },
      { id: "doing", title: "Em andamento", order: 1, color: null },
      { id: "done", title: "Concluído", order: 2, color: null },
    ],
    tasks: [],
    updatedAt: new Date().toISOString(),
  };
}

// Formatos antigos: `workspaceId` (um só), depois `workspaceIds` + `agentId`, sem host.
function migrateLegacyBoard(raw: unknown): unknown {
  const tasks = (raw as { tasks?: unknown })?.tasks;
  if (!Array.isArray(tasks)) return raw;
  const localLink = (id: unknown) => (typeof id === "string" && id ? { hostId: null, id } : null);
  return {
    ...(raw as object),
    tasks: tasks.map((task: Record<string, unknown>) => {
      if (Array.isArray(task.workspaces)) return task;
      const legacyIds = Array.isArray(task.workspaceIds) ? task.workspaceIds : [task.workspaceId];
      return {
        ...task,
        workspaces: legacyIds.map(localLink).filter(Boolean),
        agent: localLink(task.agentId),
      };
    }),
  };
}

function uniqueLinks(links: readonly KanbanLink[]): KanbanLink[] {
  return [...new Map(links.map((link) => [linkKey(link), link])).values()];
}

function normalizeBoard(board: KanbanBoard): KanbanBoard {
  const columns = [...board.columns]
    .sort((a, b) => a.order - b.order)
    .map((column, index) => ({ ...column, order: index }));

  const validColumnIds = new Set(columns.map((column) => column.id));
  const fallbackColumnId = columns[0]?.id ?? "todo";

  const tasksByColumn = new Map<string, KanbanTask[]>();
  for (const column of columns) {
    tasksByColumn.set(column.id, []);
  }

  for (const task of board.tasks) {
    const columnId = validColumnIds.has(task.columnId) ? task.columnId : fallbackColumnId;
    const bucket = tasksByColumn.get(columnId) ?? [];
    bucket.push({ ...task, columnId });
    tasksByColumn.set(columnId, bucket);
  }

  const normalizedTasks: KanbanTask[] = [];
  for (const column of columns) {
    const bucket = (tasksByColumn.get(column.id) ?? []).sort((a, b) => a.order - b.order);
    bucket.forEach((task, index) => {
      normalizedTasks.push({ ...task, order: index });
    });
  }

  return {
    version: 1,
    background: board.background,
    columns,
    tasks: normalizedTasks,
    updatedAt: board.updatedAt,
  };
}

export class KanbanStore {
  private cache: KanbanBoard | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<BoardListener>();

  subscribe(listener: BoardListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(board: KanbanBoard): void {
    for (const listener of this.listeners) {
      try {
        listener(board);
      } catch (error) {
        console.error("[paseo-kanban] subscriber error:", error);
      }
    }
  }

  async getBoard(): Promise<KanbanBoard> {
    if (this.cache) return this.cache;

    try {
      const raw = await readFile(BOARD_FILE, "utf8");
      const parsed = KanbanBoardSchema.safeParse(migrateLegacyBoard(JSON.parse(raw)));
      if (parsed.success && parsed.data.columns.length > 0) {
        this.cache = normalizeBoard(parsed.data);
        return this.cache;
      }
      console.error("[paseo-kanban] invalid board.json, falling back to default board");
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT") {
        console.error("[paseo-kanban] failed to read board.json:", error);
      }
    }

    const initial = createDefaultBoard();
    await this.persist(initial);
    this.cache = initial;
    return initial;
  }

  private async persist(board: KanbanBoard): Promise<void> {
    await mkdir(STATE_DIR, { recursive: true });
    const tempFile = `${BOARD_FILE}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tempFile, JSON.stringify(board, null, 2), "utf8");
    await rename(tempFile, BOARD_FILE);
  }

  private mutate(updater: (current: KanbanBoard) => KanbanBoard): Promise<KanbanBoard> {
    const run = this.writeQueue.then(async () => {
      const current = await this.getBoard();
      const updated = normalizeBoard({
        ...updater(current),
        version: 1,
        updatedAt: new Date().toISOString(),
      });
      await this.persist(updated);
      this.cache = updated;
      this.notify(updated);
      return updated;
    });
    this.writeQueue = run.catch(() => undefined);
    return run;
  }

  createTask(input: RpcInput<typeof taskCreateRpc>): Promise<KanbanBoard> {
    return this.mutate((board) => {
      const column = board.columns.find((col) => col.id === input.columnId);
      if (!column) {
        throw new Error("Coluna não encontrada.");
      }

      const now = new Date().toISOString();
      const columnTasks = board.tasks.filter((task) => task.columnId === column.id);
      const workspaces = uniqueLinks(input.workspaces ?? []);
      const agent = workspaces.length === 0 ? null : (input.agent ?? null);

      const newTask: KanbanTask = {
        id: `task_${randomUUID().slice(0, 8)}`,
        title: input.title,
        description: input.description ?? "",
        columnId: column.id,
        order: columnTasks.length,
        priority: input.priority ?? "medium",
        color: input.color ?? null,
        jiraKeys: [...new Set(input.jiraKeys ?? [])],
        workspaces,
        agent,
        createdAt: now,
        updatedAt: now,
      };

      return {
        ...board,
        tasks: [...board.tasks, newTask],
      };
    });
  }

  updateTask(input: RpcInput<typeof taskUpdateRpc>): Promise<KanbanBoard> {
    return this.mutate((board) => {
      const existing = board.tasks.find((task) => task.id === input.id);
      if (!existing) {
        throw new Error("Task não encontrada.");
      }

      const targetColumnId = input.columnId ?? existing.columnId;
      if (!board.columns.some((col) => col.id === targetColumnId)) {
        throw new Error("Coluna de destino não encontrada.");
      }

      const nextWorkspaces = uniqueLinks(input.workspaces ?? existing.workspaces);
      const nextAgent =
        nextWorkspaces.length === 0
          ? null
          : input.agent !== undefined
            ? input.agent
            : existing.agent;

      const updatedTask: KanbanTask = {
        ...existing,
        title: input.title ?? existing.title,
        description: input.description ?? existing.description,
        columnId: targetColumnId,
        priority: input.priority ?? existing.priority,
        color: input.color !== undefined ? input.color : existing.color,
        jiraKeys: input.jiraKeys ? [...new Set(input.jiraKeys)] : existing.jiraKeys,
        workspaces: nextWorkspaces,
        agent: nextAgent,
        updatedAt: new Date().toISOString(),
      };

      const movingColumn = targetColumnId !== existing.columnId;
      const otherTasks = board.tasks.filter((task) => task.id !== existing.id);

      if (!movingColumn && input.order === undefined) {
        return {
          ...board,
          tasks: [...otherTasks, updatedTask],
        };
      }

      const targetSiblings = otherTasks
        .filter((task) => task.columnId === targetColumnId)
        .sort((a, b) => a.order - b.order);

      const insertIndex =
        input.order !== undefined
          ? Math.max(0, Math.min(input.order, targetSiblings.length))
          : targetSiblings.length;

      targetSiblings.splice(insertIndex, 0, updatedTask);
      const reindexedTarget = targetSiblings.map((task, index) => ({ ...task, order: index }));

      return {
        ...board,
        tasks: [
          ...otherTasks.filter((task) => task.columnId !== targetColumnId),
          ...reindexedTarget,
        ],
      };
    });
  }

  // Workspace/agente arquivado no Paseo sai das tasks. Compara só o id: são aleatórios (wks_…), não colidem entre hosts.
  async unlinkArchived(kind: "workspace" | "agent", id: string): Promise<void> {
    const isLinked = (task: KanbanTask) =>
      kind === "workspace" ? task.workspaces.some((link) => link.id === id) : task.agent?.id === id;
    if (!(await this.getBoard()).tasks.some(isLinked)) return;
    await this.mutate((board) => ({
      ...board,
      tasks: board.tasks.map((task) => {
        if (!isLinked(task)) return task;
        const workspaces =
          kind === "workspace" ? task.workspaces.filter((link) => link.id !== id) : task.workspaces;
        const agent = workspaces.length === 0 || kind === "agent" ? null : task.agent;
        return { ...task, workspaces, agent, updatedAt: new Date().toISOString() };
      }),
    }));
  }

  deleteTask(input: RpcInput<typeof taskDeleteRpc>): Promise<KanbanBoard> {
    return this.mutate((board) => {
      const exists = board.tasks.some((task) => task.id === input.id);
      if (!exists) {
        throw new Error("Task não encontrada.");
      }
      return {
        ...board,
        tasks: board.tasks.filter((task) => task.id !== input.id),
      };
    });
  }

  setBackground(input: RpcInput<typeof boardBackgroundRpc>): Promise<KanbanBoard> {
    return this.mutate((board) => ({ ...board, background: input.background }));
  }

  createColumn(input: RpcInput<typeof columnCreateRpc>): Promise<KanbanBoard> {
    return this.mutate((board) => {
      const newColumn: KanbanColumn = {
        id: `col_${randomUUID().slice(0, 8)}`,
        title: input.title,
        order: board.columns.length,
        color: input.color ?? null,
      };
      return {
        ...board,
        columns: [...board.columns, newColumn],
      };
    });
  }

  updateColumn(input: RpcInput<typeof columnUpdateRpc>): Promise<KanbanBoard> {
    return this.mutate((board) => {
      const existing = board.columns.find((col) => col.id === input.id);
      if (!existing) {
        throw new Error("Coluna não encontrada.");
      }

      const remaining = board.columns
        .filter((col) => col.id !== input.id)
        .sort((a, b) => a.order - b.order);

      const updated: KanbanColumn = {
        ...existing,
        title: input.title ?? existing.title,
        color: input.color !== undefined ? input.color : existing.color,
      };

      const insertIndex =
        input.order !== undefined
          ? Math.max(0, Math.min(input.order, remaining.length))
          : existing.order;

      remaining.splice(insertIndex, 0, updated);

      return {
        ...board,
        columns: remaining.map((col, index) => ({ ...col, order: index })),
      };
    });
  }

  deleteColumn(input: RpcInput<typeof columnDeleteRpc>): Promise<KanbanBoard> {
    return this.mutate((board) => {
      if (board.columns.length <= 1) {
        throw new Error("O board precisa ter pelo menos uma coluna.");
      }

      const target = board.columns.find((col) => col.id === input.id);
      if (!target) {
        throw new Error("Coluna não encontrada.");
      }

      const remainingColumns = board.columns
        .filter((col) => col.id !== input.id)
        .sort((a, b) => a.order - b.order);

      const fallbackColumn = input.moveTasksToColumnId
        ? remainingColumns.find((col) => col.id === input.moveTasksToColumnId)
        : remainingColumns[0];

      if (input.moveTasksToColumnId && !fallbackColumn) {
        throw new Error("Coluna de destino das tasks não encontrada.");
      }

      const nextTasks =
        input.moveTasksToColumnId === null
          ? board.tasks.filter((task) => task.columnId !== input.id)
          : board.tasks.map((task) =>
              task.columnId === input.id
                ? {
                    ...task,
                    columnId: fallbackColumn!.id,
                    order: Number.MAX_SAFE_INTEGER,
                    updatedAt: new Date().toISOString(),
                  }
                : task,
            );

      return {
        ...board,
        columns: remainingColumns,
        tasks: nextTasks,
      };
    });
  }
}
