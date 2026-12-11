import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsInput, SettingsSection } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { View } from "react-native";
import { kanbanSettings } from "../shared/settings";

export function KanbanSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(kanbanSettings);
  const [draft, setDraft] = useState<string | null>(null);
  const ready = settings.status === "ready";
  const saved = ready ? settings.values.jiraBaseUrl : "";
  const value = draft ?? saved;
  const invalid = value.trim() !== "" && !/^https:\/\/[^\s/]+\S*$/.test(value.trim());

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0, padding: layout.compact ? 12 : 20, gap: 12 }}>
      <SettingsSection title="Jira">
        {ready ? (
          <SettingsInput
            label="Endereço do Jira"
            hint="Ex.: https://suaempresa.atlassian.net. Usado para abrir os tickets vinculados às tasks."
            placeholder="https://suaempresa.atlassian.net"
            initialValue={saved}
            onChangeText={setDraft}
            error={invalid ? "Use um endereço que comece com https://" : settings.saveError}
          />
        ) : null}
        <SettingsAction
          label={value.trim() === saved ? "Salvo" : "Alterações não salvas"}
          actionLabel={settings.saving ? "Salvando..." : "Salvar"}
          disabled={!ready || invalid || settings.saving || value.trim() === saved}
          onPress={() => {
            if (!ready) return;
            void settings.save({ jiraBaseUrl: value.trim() }, settings.revision).then((ok) => ok && setDraft(null));
          }}
        />
      </SettingsSection>
    </View>
  );
}
