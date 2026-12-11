import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const kanbanSettings = defineSettings({
  id: "kanban-settings",
  scope: "host",
  version: 1,
  schema: z.object({
    // Vazio = Jira não configurado; os tickets aparecem mas não abrem.
    jiraBaseUrl: z
      .string()
      .trim()
      .refine((value) => value === "" || /^https:\/\/[^\s/]+\S*$/.test(value), "Use um endereço https://")
      .default(""),
  }),
});
