import type { PluginTheme } from "@getpaseo/plugin";
import { openExternalUrl, useSettings } from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { jiraUrl } from "../shared/kanban";
import { kanbanSettings } from "../shared/settings";

/** Chips dos tickets: tocar abre o Jira; com `onRemove`, mostra um × em cada um. */
export function JiraTicketChips({
  keys,
  theme,
  onRemove,
}: {
  keys: readonly string[];
  theme: PluginTheme;
  onRemove?: (key: string) => void;
}) {
  const settings = useSettings(kanbanSettings);
  const toast = useToast();
  const baseUrl = settings.status === "ready" ? settings.values.jiraBaseUrl : "";

  function openTicket(key: string) {
    const url = jiraUrl(baseUrl, key);
    if (url) void openExternalUrl(url);
    else toast.error("Configure o endereço do Jira em Configurações > Plugins > Kanban.");
  }

  if (keys.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {keys.map((key) => (
        <View
          key={key}
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderRadius: 6,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface1,
          }}
        >
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Abrir ${key} no Jira`}
            onPress={() => openTicket(key)}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 7, paddingVertical: 3 }}
          >
            <Icon name="Ticket" size={11} color={theme.colors.accent} />
            <Text style={{ color: theme.colors.foreground, fontSize: 11, fontWeight: "600" }}>{key}</Text>
          </Pressable>
          {onRemove ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remover ${key}`}
              onPress={() => onRemove(key)}
              style={{ paddingRight: 6, paddingLeft: 2, paddingVertical: 3 }}
            >
              <Icon name="X" size={11} color={theme.colors.foregroundMuted} />
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}
