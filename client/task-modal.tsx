import type { PluginTheme } from "@getpaseo/plugin";
import { type PluginHostProps, getPaseoClient } from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type {
  KanbanColor,
  KanbanColumn,
  KanbanLink,
  KanbanPriority,
  KanbanTask,
} from "../shared/kanban";
import { parseJiraKey } from "../shared/kanban";
import { ColorPicker } from "./color-picker";
import { JiraTicketChips } from "./jira";
import { SessionPickerModal, type SessionSelection, TaskSessionPill } from "./session-ui";

const PRIORITY_OPTIONS: ReadonlyArray<{ value: KanbanPriority; label: string }> = [
  { value: "low", label: "Baixa" },
  { value: "medium", label: "Média" },
  { value: "high", label: "Alta" },
];

export function TaskModal({
  open,
  onOpenChange,
  task,
  defaultColumnId,
  defaultSession,
  columns,
  theme,
  host,
  onSave,
  onDelete,
  onOpenSession,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: KanbanTask | null;
  defaultColumnId: string;
  defaultSession: SessionSelection;
  columns: readonly KanbanColumn[];
  theme: PluginTheme;
  host: PluginHostProps["host"];
  onSave: (payload: {
    id?: string;
    title: string;
    description: string;
    columnId: string;
    priority: KanbanPriority;
    color: KanbanColor | null;
    jiraKeys: string[];
    workspaces: KanbanLink[];
    agent: KanbanLink | null;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onOpenSession?: (selection: SessionSelection) => void;
  saving: boolean;
}) {
  const toast = useToast();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [columnId, setColumnId] = useState(defaultColumnId);
  const [priority, setPriority] = useState<KanbanPriority>("medium");
  const [color, setColor] = useState<KanbanColor | null>(null);
  const [jiraKeys, setJiraKeys] = useState<string[]>([]);
  const [jiraInput, setJiraInput] = useState("");
  const [session, setSession] = useState<SessionSelection>(defaultSession);
  const [sessionPickerOpen, setSessionPickerOpen] = useState(false);
  const [sendingToAgent, setSendingToAgent] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setColumnId(task.columnId);
      setPriority(task.priority);
      setColor(task.color);
      setJiraKeys(task.jiraKeys);
      setSession({ workspaces: task.workspaces, agent: task.agent });
    } else {
      setTitle("");
      setDescription("");
      setColumnId(defaultColumnId);
      setPriority("medium");
      setColor(null);
      setJiraKeys([]);
      setSession(defaultSession);
    }
    setJiraInput("");
  }, [open, task, defaultColumnId, defaultSession]);

  function addJiraKey() {
    if (!jiraInput.trim()) return;
    const key = parseJiraKey(jiraInput);
    if (!key) {
      toast.error("Cole a chave (ex.: PROJ-123) ou o link do ticket.");
      return;
    }
    setJiraKeys((current) => (current.includes(key) ? current : [...current, key]));
    setJiraInput("");
  }

  async function handleSubmit() {
    const trimmed = title.trim();
    if (!trimmed) {
      toast.error("Digite um título para a task.");
      return;
    }
    await onSave({
      id: task?.id,
      title: trimmed,
      description: description.trim(),
      columnId,
      priority,
      color,
      jiraKeys,
      workspaces: session.workspaces,
      agent: session.agent,
    });
    onOpenChange(false);
  }

  async function handleSendToAgent() {
    const agent = session.agent;
    if (!agent) return;
    const trimmed = title.trim();
    if (!trimmed) {
      toast.error("Digite um título antes de enviar para a sessão.");
      return;
    }
    setSendingToAgent(true);
    try {
      const prompt = description.trim()
        ? `[Kanban] ${trimmed}\n\n${description.trim()}`
        : `[Kanban] ${trimmed}`;
      await getPaseoClient(agent.hostId ?? host.id).agents.ref(agent.id).send(prompt);
      toast.show("Task enviada para a sessão!", { variant: "success" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao enviar task para a sessão.");
    } finally {
      setSendingToAgent(false);
    }
  }

  return (
    <>
      <Modal
        title={task ? "Editar task" : "Nova task"}
        icon={<Icon name={task ? "Pencil" : "Plus"} size={18} color={theme.colors.foreground} />}
        open={open}
        onOpenChange={onOpenChange}
      >
        <Modal.Content>
          <View style={{ gap: 14 }}>
            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
                Título
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Ex: Implementar login com OAuth"
                placeholderTextColor={theme.colors.foregroundMuted}
                autoFocus={!task}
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
                Notas (opcional)
              </Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="Contexto ou detalhes para a task..."
                placeholderTextColor={theme.colors.foregroundMuted}
                multiline
                numberOfLines={3}
                style={{
                  color: theme.colors.foreground,
                  backgroundColor: theme.colors.surface1,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  minHeight: 76,
                  textAlignVertical: "top",
                  fontSize: 13,
                }}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
                Coluna
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {columns.map((column) => {
                  const active = column.id === columnId;
                  return (
                    <Pressable
                      key={column.id}
                      accessibilityRole="button"
                      onPress={() => setColumnId(column.id)}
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
                        {column.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
                Prioridade
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {PRIORITY_OPTIONS.map((option) => {
                  const active = priority === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      onPress={() => setPriority(option.value)}
                      style={{
                        flex: 1,
                        alignItems: "center",
                        paddingVertical: 7,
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
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
                Cor
              </Text>
              <ColorPicker value={color} onChange={setColor} theme={theme} />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
                Tickets do Jira
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={jiraInput}
                  onChangeText={setJiraInput}
                  onSubmitEditing={addJiraKey}
                  placeholder="PROJ-123 ou link do ticket"
                  placeholderTextColor={theme.colors.foregroundMuted}
                  autoCapitalize="characters"
                  accessibilityLabel="Ticket do Jira"
                  style={{
                    flex: 1,
                    color: theme.colors.foreground,
                    backgroundColor: theme.colors.surface1,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    fontSize: 13,
                  }}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={addJiraKey}
                  style={{
                    justifyContent: "center",
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.surface2,
                  }}
                >
                  <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "600" }}>
                    Adicionar
                  </Text>
                </Pressable>
              </View>
              <JiraTicketChips
                keys={jiraKeys}
                theme={theme}
                onRemove={(key) => setJiraKeys((current) => current.filter((item) => item !== key))}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, fontWeight: "600" }}>
                Workspaces do Paseo
              </Text>
              <TaskSessionPill
                workspaces={session.workspaces}
                agent={session.agent}
                theme={theme}
                onChangeSession={() => setSessionPickerOpen(true)}
                onOpenSession={
                  onOpenSession
                    ? (selection) => {
                        onOpenSession(selection);
                        onOpenChange(false);
                      }
                    : undefined
                }
              />
              {(session.workspaces.length > 0 || session.agent) && (onOpenSession || session.agent) ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                  {onOpenSession ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        onOpenSession(session);
                        onOpenChange(false);
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: theme.colors.border,
                        backgroundColor: theme.colors.surface2,
                      }}
                    >
                      <Icon name="ArrowUpRight" size={14} color={theme.colors.foreground} />
                      <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "500" }}>
                        Abrir sessão
                      </Text>
                    </Pressable>
                  ) : null}

                  {session.agent ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={sendingToAgent}
                      onPress={() => void handleSendToAgent()}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: theme.colors.border,
                        backgroundColor: theme.colors.surface2,
                        opacity: sendingToAgent ? 0.6 : 1,
                      }}
                    >
                      <Icon name="Send" size={14} color={theme.colors.foreground} />
                      <Text style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "500" }}>
                        {sendingToAgent ? "Enviando..." : "Enviar prompt para sessão"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                paddingTop: 6,
              }}
            >
              {task && onDelete ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={async () => {
                    await onDelete(task.id);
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
                  <Text style={{ color: theme.colors.statusDanger, fontSize: 13, fontWeight: "600" }}>
                    Excluir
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
                  onPress={() => void handleSubmit()}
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

      <SessionPickerModal
        open={sessionPickerOpen}
        onOpenChange={setSessionPickerOpen}
        taskTitle={title.trim() || task?.title || ""}
        selection={session}
        onChange={setSession}
        theme={theme}
      />
    </>
  );
}
