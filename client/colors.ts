import type { KanbanColor } from "../shared/kanban";

// shortcut: tons fixos (o tema do Paseo só expõe 4 cores de status); legíveis como faixa e como fundo translúcido nos temas claro e escuro.
export const KANBAN_COLORS: ReadonlyArray<{ value: KanbanColor; label: string; hex: string }> = [
  { value: "red", label: "Vermelho", hex: "#e5484d" },
  { value: "orange", label: "Laranja", hex: "#f76b15" },
  { value: "yellow", label: "Amarelo", hex: "#d6a700" },
  { value: "green", label: "Verde", hex: "#30a46c" },
  { value: "teal", label: "Turquesa", hex: "#12a594" },
  { value: "blue", label: "Azul", hex: "#3e63dd" },
  { value: "purple", label: "Roxo", hex: "#8e4ec6" },
  { value: "pink", label: "Rosa", hex: "#d6409f" },
  // Neutras
  { value: "gray", label: "Cinza", hex: "#8b8d98" },
  { value: "slate", label: "Ardósia", hex: "#5b6b82" },
  { value: "sand", label: "Areia", hex: "#b5a17f" },
  { value: "brown", label: "Marrom", hex: "#8d6a52" },
];

/** A cor como fundo translúcido (~18%), para o texto do tema continuar legível por cima. */
export function kanbanColorTint(color: KanbanColor | null): string | null {
  const hex = kanbanColorHex(color);
  return hex ? `${hex}2e` : null;
}

export function kanbanColorHex(color: KanbanColor | null): string | null {
  return KANBAN_COLORS.find((option) => option.value === color)?.hex ?? null;
}
