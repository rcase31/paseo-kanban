import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const KanbanPrioritySchema = z.enum(["low", "medium", "high"]);
export type KanbanPriority = z.infer<typeof KanbanPrioritySchema>;

export const KanbanColorSchema = z.enum([
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "purple",
  "pink",
  "gray",
  "slate",
  "sand",
  "brown",
]);
export type KanbanColor = z.infer<typeof KanbanColorSchema>;

export const JiraKeySchema = z.string().regex(/^[A-Z][A-Z0-9]+-\d+$/);

/** Aceita a chave (proj-123) ou um link do ticket; devolve a chave em maiúsculas ou null. */
export function parseJiraKey(text: string): string | null {
  return text.match(/\b([A-Za-z][A-Za-z0-9]+-\d+)\b/)?.[1]?.toUpperCase() ?? null;
}

/** Link do ticket no site configurado; null quando o site do Jira não foi configurado. */
export function jiraUrl(baseUrl: string, key: string): string | null {
  const base = baseUrl.trim().replace(/\/+$/, "");
  return base ? `${base}/browse/${key}` : null;
}

export const KanbanColumnSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  order: z.number().int().min(0),
  // Colunas salvas antes das cores não têm o campo.
  color: KanbanColorSchema.nullable().default(null),
});
export type KanbanColumn = z.infer<typeof KanbanColumnSchema>;

// Vínculo com um workspace ou agente de qualquer host conectado.
// `hostId` null = host onde o board está (vínculos criados antes do suporte a vários hosts).
export const KanbanLinkSchema = z.object({
  hostId: z.string().nullable(),
  id: z.string().min(1),
});
export type KanbanLink = z.infer<typeof KanbanLinkSchema>;

export function linkKey(link: KanbanLink): string {
  return `${link.hostId ?? ""}/${link.id}`;
}

export const KanbanTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  columnId: z.string().min(1),
  order: z.number().int().min(0),
  priority: KanbanPrioritySchema,
  // Tasks salvas antes das cores não têm o campo.
  color: KanbanColorSchema.nullable().default(null),
  // Tasks salvas antes dos tickets não têm o campo.
  jiraKeys: z.array(JiraKeySchema).default([]),
  workspaces: z.array(KanbanLinkSchema),
  agent: KanbanLinkSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type KanbanTask = z.infer<typeof KanbanTaskSchema>;

export const KanbanBackgroundSchema = z.enum(["none", "rain", "snow", "stars", "matrix"]);
export type KanbanBackground = z.infer<typeof KanbanBackgroundSchema>;

export const KanbanBoardSchema = z.object({
  version: z.literal(1),
  background: KanbanBackgroundSchema.default("none"),
  columns: z.array(KanbanColumnSchema),
  tasks: z.array(KanbanTaskSchema),
  updatedAt: z.string(),
});
export type KanbanBoard = z.infer<typeof KanbanBoardSchema>;

export const boardGetRpc = defineRpc({
  name: "kanban.board.get",
  input: z.object({}),
  output: KanbanBoardSchema,
});

export const taskCreateRpc = defineRpc({
  name: "kanban.task.create",
  input: z.object({
    title: z.string().trim().min(1),
    description: z.string().optional(),
    columnId: z.string().min(1),
    priority: KanbanPrioritySchema.optional(),
    color: KanbanColorSchema.nullable().optional(),
    jiraKeys: z.array(JiraKeySchema).optional(),
    workspaces: z.array(KanbanLinkSchema).optional(),
    agent: KanbanLinkSchema.nullable().optional(),
  }),
  output: KanbanBoardSchema,
});

export const taskUpdateRpc = defineRpc({
  name: "kanban.task.update",
  input: z.object({
    id: z.string().min(1),
    title: z.string().trim().min(1).optional(),
    description: z.string().optional(),
    columnId: z.string().min(1).optional(),
    order: z.number().int().min(0).optional(),
    priority: KanbanPrioritySchema.optional(),
    color: KanbanColorSchema.nullable().optional(),
    jiraKeys: z.array(JiraKeySchema).optional(),
    workspaces: z.array(KanbanLinkSchema).optional(),
    agent: KanbanLinkSchema.nullable().optional(),
  }),
  output: KanbanBoardSchema,
});

export const taskDeleteRpc = defineRpc({
  name: "kanban.task.delete",
  input: z.object({
    id: z.string().min(1),
  }),
  output: KanbanBoardSchema,
});

export const columnCreateRpc = defineRpc({
  name: "kanban.column.create",
  input: z.object({
    title: z.string().trim().min(1),
    color: KanbanColorSchema.nullable().optional(),
  }),
  output: KanbanBoardSchema,
});

export const columnUpdateRpc = defineRpc({
  name: "kanban.column.update",
  input: z.object({
    id: z.string().min(1),
    title: z.string().trim().min(1).optional(),
    order: z.number().int().min(0).optional(),
    color: KanbanColorSchema.nullable().optional(),
  }),
  output: KanbanBoardSchema,
});

export const columnDeleteRpc = defineRpc({
  name: "kanban.column.delete",
  input: z.object({
    id: z.string().min(1),
    moveTasksToColumnId: z.string().nullable().optional(),
  }),
  output: KanbanBoardSchema,
});

export const boardBackgroundRpc = defineRpc({
  name: "kanban.board.background",
  input: z.object({ background: KanbanBackgroundSchema }),
  output: KanbanBoardSchema,
});

export const boardWatchSubscription = defineSubscription({
  name: "kanban.board.watch",
  input: z.object({}),
  event: KanbanBoardSchema,
});
