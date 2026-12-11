import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, View } from "react-native";
import type { KanbanColor } from "../shared/kanban";
import { KANBAN_COLORS } from "./colors";

/** Bolinhas da paleta do Kanban, mais "sem cor". Usado nas tasks e nas colunas. */
export function ColorPicker({
  value,
  onChange,
  theme,
}: {
  value: KanbanColor | null;
  onChange: (color: KanbanColor | null) => void;
  theme: PluginTheme;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sem cor"
        accessibilityState={{ selected: value === null }}
        onPress={() => onChange(null)}
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 2,
          borderColor: value === null ? theme.colors.foreground : theme.colors.border,
          backgroundColor: theme.colors.surface1,
        }}
      >
        <Icon name="Ban" size={12} color={theme.colors.foregroundMuted} />
      </Pressable>
      {KANBAN_COLORS.map((option) => (
        <Pressable
          key={option.value}
          accessibilityRole="button"
          accessibilityLabel={option.label}
          accessibilityState={{ selected: value === option.value }}
          onPress={() => onChange(option.value)}
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 2,
            borderColor: value === option.value ? theme.colors.foreground : "transparent",
            backgroundColor: option.hex,
          }}
        >
          {value === option.value ? <Icon name="Check" size={13} color="#ffffff" /> : null}
        </Pressable>
      ))}
    </View>
  );
}
