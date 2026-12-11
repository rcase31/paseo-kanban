import type { PluginTheme } from "@getpaseo/plugin";
import {
  type AgentRef,
  type WorkspaceRef,
  useAgent,
  useAgents,
  useHosts,
  useWorkspace,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import { Icon, Modal, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { type KanbanLink, linkKey } from "../shared/kanban";

const RECENT_WORKSPACE_LIMIT = 10;

export interface SessionSelection {
  workspaces: KanbanLink[];
  agent: KanbanLink | null;
}

const NO_REF = "__none__";

function sameEntity(link: KanbanLink | null, ref: { hostId: string; id: string }): boolean {
  return link !== null && link.hostId === ref.hostId && link.id === ref.id;
}

function toLink(ref: { hostId: string; id: string }): KanbanLink {
  return { hostId: ref.hostId, id: ref.id };
}

// Um id sozinho só resolve no host selecionado; com o host, o ref funciona em qualquer host.
function useWorkspaceRefFor(link: KanbanLink) {
  return useWorkspaces({
    hosts: link.hostId ? [link.hostId] : undefined,
    where: (workspace) => workspace.id === link.id,
  })[0];
}

function useAgentRefFor(link: KanbanLink) {
  return useAgents({
    hosts: link.hostId ? [link.hostId] : undefined,
    where: (agent) => agent.id === link.id,
  })[0];
}

function getWorkspaceLabel(
  workspace: { title: string | null; name: string; projectDisplayName: string } | null,
  fallbackId: string,
): string {
  if (!workspace) return `Workspace (${fallbackId.slice(0, 8)})`;
  return workspace.title?.trim() || workspace.name || workspace.projectDisplayName || fallbackId;
}

function getAgentLabel(
  agent: { title: string | null; provider: string; model: string | null } | null,
  fallbackId: string,
): string {
  if (!agent) return `Sessão (${fallbackId.slice(0, 8)})`;
  if (agent.title?.trim()) return agent.title.trim();
  return agent.model ? `${agent.provider} · ${agent.model}` : agent.provider;
}

function getStatusColor(
  theme: PluginTheme,
  status: string | undefined,
): string {
  switch (status) {
    case "running":
    case "initializing":
      return theme.colors.accent;
    case "needs_input":
    case "attention":
      return theme.colors.statusWarning;
    case "failed":
    case "error":
      return theme.colors.statusDanger;
    case "done":
    case "idle":
      return theme.colors.statusSuccess;
    default:
      return theme.colors.foregroundMuted;
  }
}

function getAgentStatusText(status: string | undefined): string {
  switch (status) {
    case "running":
      return "executando";
    case "initializing":
      return "iniciando";
    case "idle":
      return "pronta";
    case "error":
      return "erro";
    case "closed":
      return "fechada";
    default:
      return "arquivada";
  }
}

function WorkspaceChip({ link, theme }: { link: KanbanLink; theme: PluginTheme }) {
  const workspace = useWorkspace(useWorkspaceRefFor(link) ?? NO_REF, (item) => ({
    title: item.title,
    name: item.name,
    projectDisplayName: item.projectDisplayName,
    indicator: item.indicator,
  }));
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: getStatusColor(theme, workspace?.indicator),
        }}
      />
      <Text
        numberOfLines={1}
        style={{ flexShrink: 1, color: theme.colors.foreground, fontSize: 11, fontWeight: "500" }}
      >
        {getWorkspaceLabel(workspace, link.id)}
      </Text>
    </View>
  );
}

function AgentChip({ link, theme }: { link: KanbanLink; theme: PluginTheme }) {
  const agent = useAgent(useAgentRefFor(link) ?? NO_REF, (item) => ({
    title: item.title,
    provider: item.provider,
    model: item.model,
    status: item.status,
    requiresAttention: item.requiresAttention,
  }));
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Icon
        name="Bot"
        size={11}
        color={getStatusColor(theme, agent?.requiresAttention ? "attention" : agent?.status)}
      />
      <Text
        numberOfLines={1}
        style={{ flexShrink: 1, color: theme.colors.foreground, fontSize: 11, fontWeight: "500" }}
      >
        {getAgentLabel(agent, link.id)}
      </Text>
    </View>
  );
}

export function TaskSessionPill({
  workspaces,
  agent,
  theme,
  onChangeSession,
  onOpenSession,
}: {
  workspaces: readonly KanbanLink[];
  agent: KanbanLink | null;
  theme: PluginTheme;
  onChangeSession: () => void;
  onOpenSession?: (selection: SessionSelection) => void;
}) {
  if (workspaces.length === 0 && !agent) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Vincular a workspaces do Paseo"
        onPress={onChangeSession}
        style={{
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          paddingHorizontal: 8,
          paddingVertical: 4,
          borderRadius: 8,
          borderWidth: 1,
          borderStyle: "dashed",
          borderColor: theme.colors.border,
        }}
      >
        <Icon name="Bot" size={12} color={theme.colors.foregroundMuted} />
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}>
          Vincular workspaces
        </Text>
      </Pressable>
    );
  }

  const openButton = (label: string, selection: SessionSelection) =>
    onOpenSession ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => onOpenSession(selection)}
        style={{
          paddingHorizontal: 6,
          paddingVertical: 4,
          borderRadius: 6,
          backgroundColor: theme.colors.surface1,
        }}
      >
        <Icon name="ArrowUpRight" size={12} color={theme.colors.foreground} />
      </Pressable>
    ) : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Alterar workspaces vinculados"
      onPress={onChangeSession}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        padding: 4,
        borderRadius: 8,
        backgroundColor: theme.colors.surface2,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      {/* Um vínculo por linha, cada um com seu atalho. */}
      <View style={{ flex: 1, gap: 4 }}>
        {workspaces.map((link) => (
          <View key={linkKey(link)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ flex: 1 }}>
              <WorkspaceChip link={link} theme={theme} />
            </View>
            {openButton("Abrir workspace no Paseo", { workspaces: [link], agent: null })}
          </View>
        ))}
        {agent ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ flex: 1 }}>
              <AgentChip link={agent} theme={theme} />
            </View>
            {openButton("Abrir sessão no Paseo", { workspaces: [], agent })}
          </View>
        ) : null}
      </View>
      <Icon name="ChevronDown" size={12} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

function AgentChoiceRow({
  agentRef,
  selected,
  onSelect,
  theme,
}: {
  agentRef: AgentRef;
  selected: boolean;
  onSelect: () => void;
  theme: PluginTheme;
}) {
  const agent = useAgent(agentRef, (item) => ({
    title: item.title,
    provider: item.provider,
    model: item.model,
    status: item.status,
    requiresAttention: item.requiresAttention,
  }));

  if (!agent) return null;

  const label = getAgentLabel(agent, agentRef.id);
  const statusColor = getStatusColor(
    theme,
    agent.requiresAttention ? "attention" : agent.status,
  );

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onSelect}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: selected ? theme.colors.accent : theme.colors.border,
        backgroundColor: selected ? theme.colors.surface2 : theme.colors.surface0,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: statusColor,
          }}
        />
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={1}
            style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "500" }}
          >
            {label}
          </Text>
          <Text
            numberOfLines={1}
            style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}
          >
            {agent.provider} · {getAgentStatusText(agent.status)}
          </Text>
        </View>
      </View>
      {selected ? <Icon name="Check" size={16} color={theme.colors.accent} /> : null}
    </Pressable>
  );
}

function WorkspaceSection({
  workspaceRef,
  agentRefs,
  selection,
  onChange,
  theme,
  hostLabel,
}: {
  workspaceRef: WorkspaceRef;
  agentRefs: readonly AgentRef[];
  hostLabel: string | null;
  selection: SessionSelection;
  onChange: (selection: SessionSelection) => void;
  theme: PluginTheme;
}) {
  const workspace = useWorkspace(workspaceRef, (item) => ({
    title: item.title,
    name: item.name,
    projectDisplayName: item.projectDisplayName,
    branch: item.branch,
  }));

  if (!workspace) return null;

  const workspaceLabel = getWorkspaceLabel(workspace, workspaceRef.id);
  const workspaceOnlySelected = selection.workspaces.some((link) => sameEntity(link, workspaceRef));
  const agentInThisWorkspace = agentRefs.some((agentRef) => sameEntity(selection.agent, agentRef));

  function toggleWorkspace() {
    if (workspaceOnlySelected) {
      onChange({
        workspaces: selection.workspaces.filter((link) => !sameEntity(link, workspaceRef)),
        agent: agentInThisWorkspace ? null : selection.agent,
      });
    } else {
      onChange({ ...selection, workspaces: [...selection.workspaces, toLink(workspaceRef)] });
    }
  }

  function toggleAgent(agentRef: AgentRef) {
    if (sameEntity(selection.agent, agentRef)) {
      onChange({ ...selection, agent: null });
      return;
    }
    onChange({
      workspaces: workspaceOnlySelected
        ? selection.workspaces
        : [...selection.workspaces, toLink(workspaceRef)],
      agent: toLink(agentRef),
    });
  }

  return (
    <View
      style={{
        gap: 8,
        padding: 12,
        borderRadius: 10,
        backgroundColor: theme.colors.surface1,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      <Pressable
        accessibilityRole="button"
        onPress={toggleWorkspace}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
          <Icon name="Folder" size={15} color={theme.colors.foregroundMuted} />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={{ color: theme.colors.foreground, fontSize: 14, fontWeight: "600" }}
            >
              {workspaceLabel}
            </Text>
            {workspace.branch || hostLabel ? (
              <Text
                numberOfLines={1}
                style={{ color: theme.colors.foregroundMuted, fontSize: 11 }}
              >
                {[hostLabel, workspace.projectDisplayName, workspace.branch]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            ) : null}
          </View>
        </View>
        <View
          style={{
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: workspaceOnlySelected ? theme.colors.accent : theme.colors.border,
            backgroundColor: workspaceOnlySelected ? theme.colors.accent : theme.colors.surface2,
          }}
        >
          <Text
            style={{
              color: workspaceOnlySelected
                ? theme.colors.accentForeground
                : theme.colors.foreground,
              fontSize: 11,
              fontWeight: "600",
            }}
          >
            {workspaceOnlySelected ? "✓ Vinculado" : "Vincular"}
          </Text>
        </View>
      </Pressable>

      {agentRefs.length > 0 ? (
        <View style={{ gap: 6, paddingLeft: 4 }}>
          {agentRefs.map((agentRef) => (
            <AgentChoiceRow
              key={agentRef.key}
              agentRef={agentRef}
              selected={sameEntity(selection.agent, agentRef)}
              onSelect={() => toggleAgent(agentRef)}
              theme={theme}
            />
          ))}
        </View>
      ) : (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
          Nenhuma sessão de agente aberta neste workspace.
        </Text>
      )}
    </View>
  );
}

export function SessionPickerModal({
  open,
  onOpenChange,
  taskTitle,
  selection,
  onChange,
  theme,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskTitle: string;
  selection: SessionSelection;
  onChange: (selection: SessionSelection) => void;
  theme: PluginTheme;
}) {
  const [search, setSearch] = useState("");
  const searchTerm = search.trim().toLowerCase();
  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const hosts = useHosts();
  const hostLabels = new Map(hosts.map((item) => [item.serverId, item.label]));
  // Sem `hosts`: consulta todos os hosts conectados.
  const recentWorkspaces = useWorkspaces({
    where: (workspace) =>
      !workspace.background &&
      !workspace.archivingAt &&
      (!searchTerm ||
        [workspace.title, workspace.name, workspace.projectDisplayName, workspace.branch].some(
          (field) => field?.toLowerCase().includes(searchTerm),
        )),
    orderBy: (a, b) =>
      (b.lastPromptAt ?? b.createdAt ?? "").localeCompare(a.lastPromptAt ?? a.createdAt ?? ""),
  });
  // Sem busca: os mais recentes, mais os já vinculados (para poder desvincular qualquer um).
  // Com busca: todos que batem com o termo.
  const workspaces = useMemo(() => {
    if (searchTerm) return recentWorkspaces;
    let recentCount = 0;
    return recentWorkspaces.filter(
      (ref) =>
        selection.workspaces.some((link) => sameEntity(link, ref)) ||
        recentCount++ < RECENT_WORKSPACE_LIMIT,
    );
  }, [recentWorkspaces, searchTerm, selection.workspaces]);
  const agentGroups = useAgents({
    where: (agent) => !agent.background,
    groupBy: (agent) => agent.workspace.key,
  });

  const agentsByWorkspace = useMemo(() => {
    const map = new Map<string, readonly AgentRef[]>();
    for (const group of agentGroups) {
      map.set(group.key, group.items);
    }
    return map;
  }, [agentGroups]);

  const unlinkedSelected = selection.workspaces.length === 0 && selection.agent === null;

  return (
    <Modal
      title="Workspaces da task"
      icon={<Icon name="Bot" size={18} color={theme.colors.foreground} />}
      open={open}
      onOpenChange={onOpenChange}
    >
      <Modal.Content scrollable={false}>
        <View style={{ gap: 12, maxHeight: 460 }}>
          {taskTitle ? (
            <Text
              numberOfLines={2}
              style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}
            >
              Task: <Text style={{ color: theme.colors.foreground, fontWeight: "600" }}>{taskTitle}</Text>
            </Text>
          ) : null}

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar workspace, projeto ou branch"
            placeholderTextColor={theme.colors.foregroundMuted}
            autoFocus
            accessibilityLabel="Buscar workspace"
            style={{
              color: theme.colors.foreground,
              backgroundColor: theme.colors.surface1,
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 9,
              fontSize: 13,
            }}
          />

          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => onChange({ workspaces: [], agent: null })}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: unlinkedSelected ? theme.colors.accent : theme.colors.border,
                backgroundColor: theme.colors.surface1,
              }}
            >
              <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>
                Sem vínculo
              </Text>
              {unlinkedSelected ? (
                <Icon name="Check" size={16} color={theme.colors.accent} />
              ) : null}
            </Pressable>

            {workspaces.length === 0 ? (
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>
                {searchTerm
                  ? `Nenhum workspace encontrado para "${search.trim()}".`
                  : "Nenhum workspace encontrado nos hosts conectados."}
              </Text>
            ) : (
              workspaces.map((workspaceRef) => (
                <WorkspaceSection
                  key={workspaceRef.key}
                  workspaceRef={workspaceRef}
                  agentRefs={agentsByWorkspace.get(workspaceRef.key) ?? []}
                  hostLabel={hosts.length > 1 ? (hostLabels.get(workspaceRef.hostId) ?? null) : null}
                  selection={selection}
                  onChange={onChange}
                  theme={theme}
                />
              ))
            )}
          </ScrollView>
        </View>
      </Modal.Content>
    </Modal>
  );
}
