import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { KanbanColor, KanbanColumn } from "../shared/kanban";
import { ColorPicker } from "./color-picker";

export function ColumnModal({
  open,
  onOpenChange,
  column,
  columns,
  taskCount,
  theme,
  onCreate,
  onUpdate,
  onDelete,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  column: KanbanColumn | null;
  columns: readonly KanbanColumn[];
  taskCount: number;
  theme: PluginTheme;
  onCreate: (payload: { title: string; color: KanbanColor | null }) => Promise<void>;
  onUpdate: (payload: {
    id: string;
    title?: string;
    order?: number;
    color?: KanbanColor | null;
  }) => Promise<void>;
  onDelete: (payload: { id: string; moveTasksToColumnId?: string | null }) => Promise<void>;
  saving: boolean;
}) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [color, setColor] = useState<KanbanColor | null>(null);
  const [moveTargetId, setMoveTargetId] = useState<string | null>(null);

  const otherColumns = column ? columns.filter((c) => c.id !== column.id) : [];
  const columnIndex = column ? columns.findIndex((c) => c.id === column.id) : -1;

  useEffect(() => {
    if (!open) return;
    setTitle(column?.title ?? "");
    setColor(column?.color ?? null);
    const firstOther = column ? columns.find((c) => c.id !== column.id) : undefined;
    setMoveTargetId(firstOther?.id ?? null);
  }, [open, column, columns]);

  async function handleSave() {
    const trimmed = title.trim();
    if (!trimmed) {
      toast.error("Digite um nome para a coluna.");
      return;
    }
    if (column) {
      await onUpdate({ id: column.id, title: trimmed, color });
    } else {
      await onCreate({ title: trimmed, color });
    }
    onOpenChange(false);
  }

  return (
    <Modal
      title={column ? "Editar coluna" : "Nova coluna"}
      icon={<Icon name={column ? "Pencil" : "Plus"} size={18} color={theme.colors.foreground} />}
      open={open}
      onOpenChange={onOpenChange}
    >
      <Modal.Content>
        <View style={{ gap: 14 }}>
          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
              Nome da coluna
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Ex: Em revisão"
              placeholderTextColor={theme.colors.foregroundMuted}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => void handleSave()}
              style={{
                color: theme.colors.foreground,
                backgroundColor: theme.colors.surface1,
                borderWidth: 1,
                borderColor: theme.colors.border,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 14,
              }}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
              Cor
            </Text>
            <ColorPicker value={color} onChange={setColor} theme={theme} />
          </View>

          {column ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
                Posição da coluna ({columnIndex + 1} de {columns.length})
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving || columnIndex <= 0}
                  onPress={async () => {
                    await onUpdate({ id: column.id, order: columnIndex - 1 });
                  }}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 8,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.surface1,
                    opacity: columnIndex <= 0 ? 0.4 : 1,
                  }}
                >
                  <Icon name="ChevronLeft" size={14} color={theme.colors.foreground} />
                  <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "500" }}>
                    Mover esquerda
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving || columnIndex >= columns.length - 1}
                  onPress={async () => {
                    await onUpdate({ id: column.id, order: columnIndex + 1 });
                  }}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 8,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.surface1,
                    opacity: columnIndex >= columns.length - 1 ? 0.4 : 1,
                  }}
                >
                  <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "500" }}>
                    Mover direita
                  </Text>
                  <Icon name="ChevronRight" size={14} color={theme.colors.foreground} />
                </Pressable>
              </View>
            </View>
          ) : null}

          {column && otherColumns.length > 0 && taskCount > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
                Ao excluir, mover {taskCount} {taskCount === 1 ? "task" : "tasks"} para:
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {otherColumns.map((other) => {
                  const active = moveTargetId === other.id;
                  return (
                    <Pressable
                      key={other.id}
                      accessibilityRole="button"
                      onPress={() => setMoveTargetId(other.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: active ? theme.colors.accent : theme.colors.border,
                        backgroundColor: active ? theme.colors.accent : theme.colors.surface1,
                      }}
                    >
                      <Text
                        style={{
                          color: active ? theme.colors.accentForeground : theme.colors.foreground,
                          fontSize: 12,
                          fontWeight: "600",
                        }}
                      >
                        {other.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              paddingTop: 6,
            }}
          >
            {column && otherColumns.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={async () => {
                  await onDelete({
                    id: column.id,
                    moveTasksToColumnId: moveTargetId ?? otherColumns[0].id,
                  });
                  onOpenChange(false);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: theme.colors.statusDanger,
                }}
              >
                <Icon name="Trash2" size={14} color={theme.colors.statusDanger} />
                <Text style={{ color: theme.colors.statusDanger, fontSize: 12, fontWeight: "600" }}>
                  Excluir coluna
                </Text>
              </Pressable>
            ) : (
              <View />
            )}

            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => onOpenChange(false)}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.surface1,
                }}
              >
                <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "500" }}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void handleSave()}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 9,
                  borderRadius: 8,
                  backgroundColor: theme.colors.accent,
                  opacity: saving ? 0.6 : 1,
                }}
              >
                <Text
                  style={{
                    color: theme.colors.accentForeground,
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  {saving ? "Salvando..." : "Salvar"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal.Content>
    </Modal>
  );
}
