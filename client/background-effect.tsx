import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from "react-native";
import type { KanbanBackground } from "../shared/kanban";

export const BACKGROUND_OPTIONS: { id: KanbanBackground; label: string }[] = [
  { id: "none", label: "Nenhum" },
  { id: "rain", label: "Chuva" },
  { id: "snow", label: "Neve" },
  { id: "stars", label: "Estrelas" },
  { id: "matrix", label: "Matrix" },
];

const COUNT: Record<Exclude<KanbanBackground, "none">, number> = {
  rain: 40,
  snow: 35,
  stars: 45,
  matrix: 22,
};

const MATRIX_CHARS = "アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789";

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function matrixColumn() {
  const length = Math.round(randomBetween(6, 16));
  return Array.from({ length }, () => MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)]).join("\n");
}

function makeParticles(style: Exclude<KanbanBackground, "none">) {
  return Array.from({ length: COUNT[style] }, () => ({
    left: Math.random() * 100,
    top: Math.random() * 100,
    size: style === "rain" ? randomBetween(10, 28) : style === "snow" ? randomBetween(2, 4.5) : randomBetween(1.5, 2.5),
    sway: randomBetween(-16, 16),
    duration:
      style === "rain"
        ? randomBetween(1100, 2500)
        : style === "snow"
          ? randomBetween(7000, 13000)
          : style === "stars"
            ? randomBetween(2500, 6000)
            : randomBetween(6000, 12000),
    delay: Math.random() * 2500,
    opacity: randomBetween(0.12, 0.34),
    text: style === "matrix" ? matrixColumn() : "",
    progress: new Animated.Value(Math.random()),
  }));
}

export function BackgroundEffect({ style, theme }: { style: KanbanBackground; theme: PluginTheme }) {
  if (style === "none") return null;
  // key remonta o efeito ao trocar de estilo, recriando as partículas.
  return <ParticleLayer key={style} style={style} theme={theme} />;
}

function ParticleLayer({ style, theme }: { style: Exclude<KanbanBackground, "none">; theme: PluginTheme }) {
  const particles = useMemo(() => makeParticles(style), [style]);
  const [height, setHeight] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const falls = style !== "stars";

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => alive && setReduceMotion(value))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion || height === 0) return;
    const loops = particles.map((particle) => {
      particle.progress.setValue(0);
      return Animated.loop(
        Animated.sequence([
          Animated.delay(particle.delay),
          Animated.timing(particle.progress, {
            toValue: 1,
            duration: particle.duration,
            easing: Easing.linear,
            useNativeDriver: false,
          }),
        ]),
      );
    });
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [particles, height, reduceMotion]);

  // Parado (movimento reduzido) cada partícula fica no ponto aleatório inicial.
  const fall = (progress: Animated.Value, length: number) =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [-length - 20, height + 20] });

  return (
    <View
      pointerEvents="none"
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" }}
    >
      {height > 0 &&
        particles.map((particle, index) => {
          if (style === "matrix") {
            const length = particle.text.length * 7;
            return (
              <Animated.Text
                key={index}
                style={{
                  position: "absolute",
                  top: 0,
                  left: `${particle.left}%`,
                  color: theme.colors.statusSuccess,
                  fontFamily: "monospace",
                  fontSize: 11,
                  lineHeight: 13,
                  opacity: particle.opacity,
                  transform: [{ translateY: fall(particle.progress, length) }],
                }}
              >
                {particle.text}
              </Animated.Text>
            );
          }

          const isRain = style === "rain";
          return (
            <Animated.View
              key={index}
              style={{
                position: "absolute",
                top: falls ? 0 : `${particle.top}%`,
                left: `${particle.left}%`,
                width: isRain ? 1.5 : particle.size,
                height: particle.size,
                borderRadius: isRain ? 1 : particle.size,
                backgroundColor: isRain ? theme.colors.accent : theme.colors.foreground,
                opacity:
                  style === "stars"
                    ? particle.progress.interpolate({
                        inputRange: [0, 0.5, 1],
                        outputRange: [0.04, particle.opacity + 0.1, 0.04],
                      })
                    : particle.opacity,
                transform: falls
                  ? [
                      ...(isRain ? [{ rotate: "12deg" }] : []),
                      { translateY: fall(particle.progress, particle.size) },
                      ...(style === "snow"
                        ? [
                            {
                              translateX: particle.progress.interpolate({
                                inputRange: [0, 0.5, 1],
                                outputRange: [0, particle.sway, 0],
                              }),
                            },
                          ]
                        : []),
                    ]
                  : [],
              }}
            />
          );
        })}
    </View>
  );
}

export function BackgroundMenu({
  value,
  onChange,
  theme,
}: {
  value: KanbanBackground;
  onChange: (value: KanbanBackground) => void;
  theme: PluginTheme;
}) {
  const [open, setOpen] = useState(false);

  return (
    <View style={{ zIndex: 20 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fundo do Kanban"
        onPress={() => setOpen((current) => !current)}
        style={{
          padding: 8,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: open ? theme.colors.accent : theme.colors.border,
          backgroundColor: theme.colors.surface1,
        }}
      >
        <Icon name="Sparkles" size={15} color={theme.colors.foreground} />
      </Pressable>
      {open && (
        <View
          style={{
            position: "absolute",
            top: 40,
            right: 0,
            minWidth: 150,
            padding: 4,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface1,
            zIndex: 20,
          }}
        >
          {BACKGROUND_OPTIONS.map((option) => {
            const selected = option.id === value;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="menuitem"
                accessibilityState={{ selected }}
                onPress={() => {
                  setOpen(false);
                  if (!selected) onChange(option.id);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 6,
                  backgroundColor: selected ? theme.colors.surface2 : "transparent",
                }}
              >
                <Text style={{ color: theme.colors.foreground, fontSize: 13 }}>{option.label}</Text>
                {selected && <Icon name="Check" size={13} color={theme.colors.accent} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
