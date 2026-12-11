import type { PluginTheme } from "@getpaseo/plugin";
import {
  type PluginScreenProps,
  useRpc,
  useSubscription,
} from "@getpaseo/plugin/client";
import { Icon, Loading, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BackgroundEffect, BackgroundMenu } from "./background-effect";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  PanResponder,
  type PanResponderGestureState,
  Pressable,
  Text,
  View,
} from "react-native";
import {
  type KanbanBoard,
  type KanbanColumn,
  type KanbanLink,
  type KanbanPriority,
  type KanbanTask,
  boardGetRpc,
  boardWatchSubscription,
  boardBackgroundRpc,
  columnCreateRpc,
  columnDeleteRpc,
  columnUpdateRpc,
  taskCreateRpc,
  taskDeleteRpc,
  taskUpdateRpc,
} from "../shared/kanban";
import { kanbanColorHex, kanbanColorTint } from "./colors";
import { ColumnModal } from "./column-modal";
import { JiraTicketChips } from "./jira";
import {
  SessionPickerModal,
  type SessionSelection,
  TaskSessionPill,
} from "./session-ui";
import { TaskModal } from "./task-modal";

const NO_SESSION: SessionSelection = { workspaces: [], agent: null };

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ActiveDragState {
  task: KanbanTask;
  left: number;
  top: number;
  width: number;
  targetColumnId: string | null;
  targetVisualIndex: number;
}

interface DragSessionGeometry {
  task: KanbanTask;
  boardOrigin: { x: number; y: number };
  grabOffset: { x: number; y: number };
  cardWidth: number;
  columnRects: Map<string, Rect>;
  cardRects: Map<string, Rect>;
}

function measureNode(node: View): Promise<Rect | null> {
  return new Promise((resolve) => {
    try {
      node.measureInWindow((x, y, width, height) => {
        if (
          Number.isFinite(x) &&
          Number.isFinite(y) &&
          Number.isFinite(width) &&
          Number.isFinite(height)
        ) {
          resolve({ x, y, width, height });
        } else {
          resolve(null);
        }
      });
    } catch {
      resolve(null);
    }
  });
}

function getPointerCoords(
  evt: GestureResponderEvent,
  gs: PanResponderGestureState,
): { x: number; y: number } {
  const x =
    gs.moveX !== 0
      ? gs.moveX
      : evt.nativeEvent.pageX || gs.x0 + gs.dx;
  const y =
    gs.moveY !== 0
      ? gs.moveY
      : evt.nativeEvent.pageY || gs.y0 + gs.dy;
  return { x, y };
}

function getPriorityStyle(priority: KanbanPriority, theme: PluginTheme) {
  switch (priority) {
    case "high":
      return { label: "Alta", color: theme.colors.statusDanger };
    case "low":
      return { label: "Baixa", color: theme.colors.foregroundMuted };
    default:
      return { label: "Média", color: theme.colors.statusWarning };
  }
}

function TaskCard({
  task,
  canMoveLeft,
  canMoveRight,
  leftColumnTitle,
  rightColumnTitle,
  isBeingDragged,
  theme,
  registerCardRef,
  onStartDrag,
  onMoveDrag,
  onEndDrag,
  onCancelDrag,
  onMoveLeft,
  onMoveRight,
  onEdit,
  onChangeSession,
  onOpenSession,
}: {
  task: KanbanTask;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  leftColumnTitle?: string;
  rightColumnTitle?: string;
  isBeingDragged: boolean;
  theme: PluginTheme;
  registerCardRef: (id: string, node: View | null) => void;
  onStartDrag: (task: KanbanTask, x: number, y: number) => void;
  onMoveDrag: (x: number, y: number) => void;
  onEndDrag: (x: number, y: number) => void;
  onCancelDrag: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onEdit: () => void;
  onChangeSession: () => void;
  onOpenSession?: (selection: SessionSelection) => void;
}) {
  const priorityInfo = getPriorityStyle(task.priority, theme);
  const colorHex = kanbanColorHex(task.color);

  const handlersRef = useRef({
    task,
    onStartDrag,
    onMoveDrag,
    onEndDrag,
    onCancelDrag,
  });
  handlersRef.current = {
    task,
    onStartDrag,
    onMoveDrag,
    onEndDrag,
    onCancelDrag,
  };

  const cardPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gs) =>
          Math.abs(gs.dx) > 7 || Math.abs(gs.dy) > 7,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt, gs) => {
          const { x, y } = getPointerCoords(evt, gs);
          handlersRef.current.onStartDrag(handlersRef.current.task, x, y);
        },
        onPanResponderMove: (evt, gs) => {
          const { x, y } = getPointerCoords(evt, gs);
          handlersRef.current.onMoveDrag(x, y);
        },
        onPanResponderRelease: (evt, gs) => {
          const { x, y } = getPointerCoords(evt, gs);
          handlersRef.current.onEndDrag(x, y);
        },
        onPanResponderTerminate: () => {
          handlersRef.current.onCancelDrag();
        },
      }),
    [],
  );

  const gripPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt, gs) => {
          const { x, y } = getPointerCoords(evt, gs);
          handlersRef.current.onStartDrag(handlersRef.current.task, x, y);
        },
        onPanResponderMove: (evt, gs) => {
          const { x, y } = getPointerCoords(evt, gs);
          handlersRef.current.onMoveDrag(x, y);
        },
        onPanResponderRelease: (evt, gs) => {
          const { x, y } = getPointerCoords(evt, gs);
          handlersRef.current.onEndDrag(x, y);
        },
        onPanResponderTerminate: () => {
          handlersRef.current.onCancelDrag();
        },
      }),
    [],
  );

  return (
    <View
      ref={(node) => registerCardRef(task.id, node)}
      {...cardPanResponder.panHandlers}
      style={{
        gap: 10,
        padding: 12,
        borderRadius: 10,
        backgroundColor: theme.colors.surface0,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderLeftWidth: colorHex ? 5 : 1,
        borderLeftColor: colorHex ?? theme.colors.border,
        opacity: isBeingDragged ? 0.3 : 1,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
        <View
          {...gripPanResponder.panHandlers}
          accessibilityLabel={`Arrastar task ${task.title}`}
          style={{
            paddingVertical: 2,
            paddingRight: 2,
            marginTop: 1,
          }}
        >
          <Icon name="GripVertical" size={14} color={theme.colors.foregroundMuted} />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Editar task ${task.title}`}
          onPress={onEdit}
          style={{ flex: 1, gap: 5 }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: priorityInfo.color,
                }}
              />
              <Text
                selectable={false}
                style={{ color: priorityInfo.color, fontSize: 11, fontWeight: "600" }}
              >
                {priorityInfo.label}
              </Text>
            </View>
            <Icon name="Pencil" size={13} color={theme.colors.foregroundMuted} />
          </View>

          <Text
            selectable={false}
            style={{
              color: theme.colors.foreground,
              fontSize: 14,
              fontWeight: "600",
              lineHeight: 19,
            }}
          >
            {task.title}
          </Text>

          {task.description ? (
            <Text
              selectable={false}
              numberOfLines={2}
              style={{
                color: theme.colors.foregroundMuted,
                fontSize: 12,
                lineHeight: 17,
              }}
            >
              {task.description}
            </Text>
          ) : null}
        </Pressable>
      </View>

      <JiraTicketChips keys={task.jiraKeys} theme={theme} />

      <TaskSessionPill
        workspaces={task.workspaces}
        agent={task.agent}
        theme={theme}
        onChangeSession={onChangeSession}
        onOpenSession={onOpenSession}
      />

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          paddingTop: 4,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={leftColumnTitle ? `Mover para ${leftColumnTitle}` : "Mover esquerda"}
          disabled={!canMoveLeft}
          onPress={onMoveLeft}
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
            paddingVertical: 5,
            borderRadius: 6,
            backgroundColor: theme.colors.surface1,
            opacity: canMoveLeft ? 1 : 0.3,
          }}
        >
          <Icon name="ChevronLeft" size={14} color={theme.colors.foreground} />
          <Text
            selectable={false}
            numberOfLines={1}
            style={{ color: theme.colors.foregroundMuted, fontSize: 11, maxWidth: 92 }}
          >
            {leftColumnTitle ?? "Voltar"}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={rightColumnTitle ? `Mover para ${rightColumnTitle}` : "Mover direita"}
          disabled={!canMoveRight}
          onPress={onMoveRight}
          style={{
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
            paddingVertical: 5,
            borderRadius: 6,
            backgroundColor: theme.colors.surface1,
            opacity: canMoveRight ? 1 : 0.3,
          }}
        >
          <Text
            selectable={false}
            numberOfLines={1}
            style={{ color: theme.colors.foregroundMuted, fontSize: 11, maxWidth: 92 }}
          >
            {rightColumnTitle ?? "Avançar"}
          </Text>
          <Icon name="ChevronRight" size={14} color={theme.colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}

function ColumnDragGrip({
  title,
  theme,
  onStart,
  onMove,
  onEnd,
  onCancel,
}: {
  title: string;
  theme: PluginTheme;
  onStart: (x: number) => void;
  onMove: (x: number) => void;
  onEnd: (x: number) => void;
  onCancel: () => void;
}) {
  const handlersRef = useRef({ onStart, onMove, onEnd, onCancel });
  handlersRef.current = { onStart, onMove, onEnd, onCancel };
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt, gs) => handlersRef.current.onStart(getPointerCoords(evt, gs).x),
        onPanResponderMove: (evt, gs) => handlersRef.current.onMove(getPointerCoords(evt, gs).x),
        onPanResponderRelease: (evt, gs) => handlersRef.current.onEnd(getPointerCoords(evt, gs).x),
        onPanResponderTerminate: () => handlersRef.current.onCancel(),
      }),
    [],
  );
  return (
    <View
      {...panResponder.panHandlers}
      accessibilityLabel={`Arrastar coluna ${title}`}
      style={{ paddingVertical: 4, paddingRight: 2 }}
    >
      <Icon name="GripVertical" size={14} color={theme.colors.foregroundMuted} />
    </View>
  );
}

function ColumnDropIndicator({ theme }: { theme: PluginTheme }) {
  return <View style={{ width: 4, borderRadius: 2, backgroundColor: theme.colors.accent }} />;
}

function DragGhostCard({
  drag,
  theme,
}: {
  drag: ActiveDragState;
  theme: PluginTheme;
}) {
  const priorityInfo = getPriorityStyle(drag.task.priority, theme);
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: drag.left,
        top: drag.top,
        width: drag.width,
        padding: 12,
        borderRadius: 10,
        backgroundColor: theme.colors.surface0,
        borderWidth: 2,
        borderColor: theme.colors.accent,
        borderLeftWidth: drag.task.color ? 5 : 2,
        borderLeftColor: kanbanColorHex(drag.task.color) ?? theme.colors.accent,
        gap: 6,
        shadowColor: "#000000",
        shadowOpacity: 0.25,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        <View
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: priorityInfo.color,
          }}
        />
        <Text style={{ color: priorityInfo.color, fontSize: 11, fontWeight: "600" }}>
          {priorityInfo.label}
        </Text>
      </View>
      <Text
        numberOfLines={2}
        style={{
          color: theme.colors.foreground,
          fontSize: 14,
          fontWeight: "600",
          lineHeight: 19,
        }}
      >
        {drag.task.title}
      </Text>
    </View>
  );
}

export function KanbanScreen({ theme, host, layout, navigation }: PluginScreenProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const boardQueryKey = useMemo(
    () => ["paseo-kanban", host.id, "board"] as const,
    [host.id],
  );

  const fetchBoard = useRpc(boardGetRpc);
  const createTaskRpcFn = useRpc(taskCreateRpc);
  const updateTaskRpcFn = useRpc(taskUpdateRpc);
  const deleteTaskRpcFn = useRpc(taskDeleteRpc);
  const createColumnRpcFn = useRpc(columnCreateRpc);
  const setBackgroundRpcFn = useRpc(boardBackgroundRpc);
  const updateColumnRpcFn = useRpc(columnUpdateRpc);
  const deleteColumnRpcFn = useRpc(columnDeleteRpc);

  const boardQuery = useQuery({
    queryKey: boardQueryKey,
    queryFn: () => fetchBoard({}),
  });

  useSubscription(boardWatchSubscription, {}, (board) => {
    queryClient.setQueryData(boardQueryKey, board);
  });

  function applyBoardResult(board: KanbanBoard) {
    queryClient.setQueryData(boardQueryKey, board);
  }

  function handleMutationError(error: unknown) {
    toast.error(error instanceof Error ? error.message : "Erro ao atualizar o Kanban.");
  }

  const createTaskMutation = useMutation({
    mutationFn: createTaskRpcFn,
    onSuccess: applyBoardResult,
    onError: handleMutationError,
  });
  const updateTaskMutation = useMutation({
    mutationFn: updateTaskRpcFn,
    onSuccess: applyBoardResult,
    onError: handleMutationError,
  });
  const deleteTaskMutation = useMutation({
    mutationFn: deleteTaskRpcFn,
    onSuccess: applyBoardResult,
    onError: handleMutationError,
  });
  const backgroundMutation = useMutation({
    mutationFn: setBackgroundRpcFn,
    onSuccess: applyBoardResult,
    onError: handleMutationError,
  });
  const createColumnMutation = useMutation({
    mutationFn: createColumnRpcFn,
    onSuccess: applyBoardResult,
    onError: handleMutationError,
  });
  const updateColumnMutation = useMutation({
    mutationFn: updateColumnRpcFn,
    onSuccess: applyBoardResult,
    onError: handleMutationError,
  });
  const deleteColumnMutation = useMutation({
    mutationFn: deleteColumnRpcFn,
    onSuccess: applyBoardResult,
    onError: handleMutationError,
  });

  const [compactColumnId, setCompactColumnId] = useState<string | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<KanbanTask | null>(null);
  const [taskDefaultColumnId, setTaskDefaultColumnId] = useState<string>("todo");

  const [sessionPickerTask, setSessionPickerTask] = useState<KanbanTask | null>(null);

  const [columnModalOpen, setColumnModalOpen] = useState(false);
  const [editingColumn, setEditingColumn] = useState<KanbanColumn | null>(null);

  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);

  const boardRef = useRef<View | null>(null);
  const columnRefs = useRef<Map<string, View>>(new Map());
  const cardRefs = useRef<Map<string, View>>(new Map());
  const dragSessionRef = useRef<DragSessionGeometry | null>(null);
  const dragTokenRef = useRef(0);

  const registerColumnRef = useCallback((id: string, node: View | null) => {
    if (node) {
      columnRefs.current.set(id, node);
    } else {
      columnRefs.current.delete(id);
    }
  }, []);

  const registerCardRef = useCallback((id: string, node: View | null) => {
    if (node) {
      cardRefs.current.set(id, node);
    } else {
      cardRefs.current.delete(id);
    }
  }, []);

  const board = boardQuery.data;
  const columns = useMemo(
    () => (board ? [...board.columns].sort((a, b) => a.order - b.order) : []),
    [board],
  );

  useEffect(() => {
    if (columns.length === 0) return;
    if (!compactColumnId || !columns.some((col) => col.id === compactColumnId)) {
      setCompactColumnId(columns[0].id);
    }
  }, [columns, compactColumnId]);

  // Vínculos antigos sem host pertencem ao host deste board.
  const allTasks = useMemo(() => {
    const withHost = (link: KanbanLink): KanbanLink =>
      link.hostId ? link : { ...link, hostId: host.id };
    return (board?.tasks ?? []).map((task) => ({
      ...task,
      workspaces: task.workspaces.map(withHost),
      agent: task.agent && withHost(task.agent),
    }));
  }, [board, host.id]);
  const pickerTask = sessionPickerTask
    ? (allTasks.find((task) => task.id === sessionPickerTask.id) ?? null)
    : null;

  const computeDropTarget = useCallback(
    (
      pointerX: number,
      pointerY: number,
      geometry: DragSessionGeometry,
    ): { targetColumnId: string | null; targetVisualIndex: number } => {
      let matchedColumnId: string | null = null;

      for (const [colId, rect] of geometry.columnRects.entries()) {
        if (
          pointerX >= rect.x &&
          pointerX <= rect.x + rect.width &&
          pointerY >= rect.y &&
          pointerY <= rect.y + rect.height
        ) {
          matchedColumnId = colId;
          break;
        }
      }

      if (!matchedColumnId && !layout.compact) {
        for (const [colId, rect] of geometry.columnRects.entries()) {
          if (pointerX >= rect.x && pointerX <= rect.x + rect.width) {
            matchedColumnId = colId;
            break;
          }
        }
      }

      if (!matchedColumnId) {
        return { targetColumnId: null, targetVisualIndex: 0 };
      }

      const siblings = allTasks
        .filter((item) => item.columnId === matchedColumnId && item.id !== geometry.task.id)
        .sort((a, b) => a.order - b.order);

      let insertIndex = siblings.length;
      for (let i = 0; i < siblings.length; i += 1) {
        const cardRect = geometry.cardRects.get(siblings[i].id);
        if (!cardRect) continue;
        if (pointerY < cardRect.y + cardRect.height / 2) {
          insertIndex = i;
          break;
        }
      }

      return { targetColumnId: matchedColumnId, targetVisualIndex: insertIndex };
    },
    [allTasks, layout.compact],
  );

  const measureLayout = useCallback(async () => {
    const boardNode = boardRef.current;
    const measureAll = (refs: Map<string, View>) =>
      Promise.all(
        Array.from(refs.entries()).map(async ([id, node]) => [id, await measureNode(node)] as const),
      ).then((entries) => {
        const rects = new Map<string, Rect>();
        for (const [id, rect] of entries) if (rect) rects.set(id, rect);
        return rects;
      });
    const [boardRect, columnRects, cardRects] = await Promise.all([
      boardNode ? measureNode(boardNode) : Promise.resolve(null),
      measureAll(columnRefs.current),
      measureAll(cardRefs.current),
    ]);
    return { boardRect, columnRects, cardRects };
  }, []);

  const handleStartDrag = useCallback(
    (task: KanbanTask, x: number, y: number) => {
      const token = ++dragTokenRef.current;
      void measureLayout().then(({ boardRect, columnRects, cardRects }) => {
        const cardRect = cardRects.get(task.id);
        if (dragTokenRef.current !== token || !boardRect || !cardRect) return;

        const geometry: DragSessionGeometry = {
          task,
          boardOrigin: { x: boardRect.x, y: boardRect.y },
          grabOffset: { x: x - cardRect.x, y: y - cardRect.y },
          cardWidth: cardRect.width,
          columnRects,
          cardRects,
        };
        dragSessionRef.current = geometry;

        const target = computeDropTarget(x, y, geometry);
        setActiveDrag({
          task,
          left: x - geometry.grabOffset.x - geometry.boardOrigin.x,
          top: y - geometry.grabOffset.y - geometry.boardOrigin.y,
          width: geometry.cardWidth,
          targetColumnId: target.targetColumnId,
          targetVisualIndex: target.targetVisualIndex,
        });
      });
    },
    [computeDropTarget, measureLayout],
  );

  const handleMoveDrag = useCallback(
    (x: number, y: number) => {
      const geometry = dragSessionRef.current;
      if (!geometry) return;
      const target = computeDropTarget(x, y, geometry);
      setActiveDrag({
        task: geometry.task,
        left: x - geometry.grabOffset.x - geometry.boardOrigin.x,
        top: y - geometry.grabOffset.y - geometry.boardOrigin.y,
        width: geometry.cardWidth,
        targetColumnId: target.targetColumnId,
        targetVisualIndex: target.targetVisualIndex,
      });
    },
    [computeDropTarget],
  );

  // Arrastar coluna: `targetIndex` é a posição entre as outras colunas (o mesmo `order` que o servidor espera).
  const [columnDrag, setColumnDrag] = useState<{ columnId: string; targetIndex: number } | null>(
    null,
  );
  const columnDragRef = useRef<{ columnId: string; others: Rect[] } | null>(null);

  const columnInsertIndex = (x: number, others: Rect[]) => {
    const index = others.findIndex((rect) => x < rect.x + rect.width / 2);
    return index === -1 ? others.length : index;
  };

  const columnDragHandlers = (columnId: string) => ({
    onStart: (x: number) => {
      const token = ++dragTokenRef.current;
      void measureLayout().then(({ columnRects }) => {
        if (dragTokenRef.current !== token) return;
        const others = columns
          .filter((column) => column.id !== columnId)
          .map((column) => columnRects.get(column.id))
          .filter((rect): rect is Rect => Boolean(rect));
        columnDragRef.current = { columnId, others };
        setColumnDrag({ columnId, targetIndex: columnInsertIndex(x, others) });
      });
    },
    onMove: (x: number) => {
      const geometry = columnDragRef.current;
      if (!geometry) return;
      const targetIndex = columnInsertIndex(x, geometry.others);
      setColumnDrag((current) =>
        current?.targetIndex === targetIndex ? current : { columnId, targetIndex },
      );
    },
    onEnd: (x: number) => {
      dragTokenRef.current += 1;
      const geometry = columnDragRef.current;
      columnDragRef.current = null;
      setColumnDrag(null);
      if (!geometry) return;
      const targetIndex = columnInsertIndex(x, geometry.others);
      if (targetIndex === columns.findIndex((column) => column.id === columnId)) return;
      void updateColumnMutation.mutateAsync({ id: columnId, order: targetIndex });
    },
    onCancel: () => {
      dragTokenRef.current += 1;
      columnDragRef.current = null;
      setColumnDrag(null);
    },
  });

  const handleCancelDrag = useCallback(() => {
    dragTokenRef.current += 1;
    dragSessionRef.current = null;
    setActiveDrag(null);
  }, []);

  const handleEndDrag = useCallback(
    (x: number, y: number) => {
      dragTokenRef.current += 1;
      const geometry = dragSessionRef.current;
      dragSessionRef.current = null;
      setActiveDrag(null);
      if (!geometry) return;

      const { targetColumnId, targetVisualIndex } = computeDropTarget(x, y, geometry);
      if (!targetColumnId) return;

      const visibleSiblings = allTasks
        .filter((item) => item.columnId === targetColumnId && item.id !== geometry.task.id)
        .sort((a, b) => a.order - b.order);

      const allTargetSiblings = allTasks
        .filter((item) => item.columnId === targetColumnId && item.id !== geometry.task.id)
        .sort((a, b) => a.order - b.order);

      let targetOrder: number;
      if (targetVisualIndex >= visibleSiblings.length) {
        targetOrder = allTargetSiblings.length;
      } else {
        const anchorTask = visibleSiblings[targetVisualIndex];
        const anchorIndex = allTargetSiblings.findIndex((item) => item.id === anchorTask.id);
        targetOrder = anchorIndex >= 0 ? anchorIndex : allTargetSiblings.length;
      }

      if (targetColumnId === geometry.task.columnId && targetOrder === geometry.task.order) {
        return;
      }

      void updateTaskMutation.mutateAsync({
        id: geometry.task.id,
        columnId: targetColumnId,
        order: targetOrder,
      });
    },
    [allTasks, computeDropTarget, updateTaskMutation],
  );

  function openNewTaskModal(columnId?: string) {
    setEditingTask(null);
    setTaskDefaultColumnId(columnId ?? compactColumnId ?? columns[0]?.id ?? "todo");
    setTaskModalOpen(true);
  }

  function openEditTaskModal(task: KanbanTask) {
    setEditingTask(task);
    setTaskDefaultColumnId(task.columnId);
    setTaskModalOpen(true);
  }

  function openTargetSession(selection: SessionSelection) {
    if (!navigation) return;
    // No focusHost: it would replace the user's sidebar host/project/label filters.
    if (selection.agent) {
      navigation.openAgent({
        agentId: selection.agent.id,
        serverId: selection.agent.hostId ?? host.id,
      });
      return;
    }
    const workspace = selection.workspaces[0];
    if (workspace) {
      navigation.openWorkspace({
        workspaceId: workspace.id,
        serverId: workspace.hostId ?? host.id,
      });
    }
  }

  const isSaving =
    createTaskMutation.isPending ||
    updateTaskMutation.isPending ||
    deleteTaskMutation.isPending ||
    createColumnMutation.isPending ||
    updateColumnMutation.isPending ||
    deleteColumnMutation.isPending;

  if (boardQuery.isPending && !board) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
        <Loading />
      </View>
    );
  }

  if (boardQuery.isError && !board) {
    return (
      <View
        style={{
          flex: 1,
          padding: 24,
          gap: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.colors.surface0,
        }}
      >
        <Text style={{ color: theme.colors.statusDanger, fontSize: 14, textAlign: "center" }}>
          Não foi possível carregar o Kanban.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void boardQuery.refetch()}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 8,
            backgroundColor: theme.colors.accent,
          }}
        >
          <Text style={{ color: theme.colors.accentForeground, fontSize: 13, fontWeight: "600" }}>
            Tentar novamente
          </Text>
        </Pressable>
      </View>
    );
  }

  function renderColumn(column: KanbanColumn, columnIndex: number, fullWidth: boolean) {
    const prevColumn = columnIndex > 0 ? columns[columnIndex - 1] : undefined;
    const nextColumn = columnIndex < columns.length - 1 ? columns[columnIndex + 1] : undefined;
    const columnTasks = allTasks
      .filter((task) => task.columnId === column.id)
      .sort((a, b) => a.order - b.order);

    const isDropTarget =
      activeDrag?.targetColumnId === column.id;
    const columnColor = kanbanColorHex(column.color);
    const columnTint = kanbanColorTint(column.color);
    const visibleWithoutDragged = activeDrag
      ? columnTasks.filter((task) => task.id !== activeDrag.task.id)
      : columnTasks;

    return (
      <View
        key={column.id}
        ref={fullWidth ? undefined : (node) => registerColumnRef(column.id, node)}
        style={{
          width: fullWidth ? "100%" : undefined,
          flex: 1,
          minWidth: fullWidth ? undefined : 340,
          maxHeight: "100%",
          borderRadius: 12,
          backgroundColor: isDropTarget
            ? theme.colors.surface2
            : (columnTint ?? theme.colors.surface1),
          borderWidth: isDropTarget ? 2 : 1,
          borderColor: isDropTarget ? theme.colors.accent : (columnColor ?? theme.colors.border),
          padding: 10,
          gap: 10,
          opacity: columnDrag?.columnId === column.id ? 0.4 : 1,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            paddingHorizontal: 2,
          }}
        >
          {fullWidth ? null : (
            <ColumnDragGrip title={column.title} theme={theme} {...columnDragHandlers(column.id)} />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Editar coluna ${column.title}`}
            onPress={() => {
              setEditingColumn(column);
              setColumnModalOpen(true);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}
          >
            <Text
              numberOfLines={1}
              style={{
                color: theme.colors.foreground,
                fontSize: 14,
                fontWeight: "700",
                flexShrink: 1,
              }}
            >
              {column.title}
            </Text>
            <View
              style={{
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: 999,
                backgroundColor: theme.colors.surface2,
              }}
            >
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 11, fontWeight: "600" }}>
                {columnTasks.length}
              </Text>
            </View>
            <Icon name="Pencil" size={12} color={theme.colors.foregroundMuted} />
          </Pressable>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Adicionar task em ${column.title}`}
              onPress={() => openNewTaskModal(column.id)}
              style={{
                padding: 6,
                borderRadius: 6,
                backgroundColor: theme.colors.surface2,
              }}
            >
              <Icon name="Plus" size={14} color={theme.colors.foreground} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Configurar coluna ${column.title}`}
              onPress={() => {
                setEditingColumn(column);
                setColumnModalOpen(true);
              }}
              style={{
                padding: 6,
                borderRadius: 6,
                backgroundColor: theme.colors.surface2,
              }}
            >
              <Icon name="Settings2" size={14} color={theme.colors.foregroundMuted} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          scrollEnabled={!activeDrag && !columnDrag}
          contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
        >
          {columnTasks.length === 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => openNewTaskModal(column.id)}
              style={{
                paddingVertical: 20,
                paddingHorizontal: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: isDropTarget ? theme.colors.accent : theme.colors.border,
                alignItems: "center",
                gap: 4,
              }}
            >
              <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
                {isDropTarget ? "Soltar task aqui" : "Nenhuma task aqui"}
              </Text>
              {!isDropTarget ? (
                <Text style={{ color: theme.colors.accent, fontSize: 12, fontWeight: "600" }}>
                  + Adicionar task
                </Text>
              ) : null}
            </Pressable>
          ) : (
            <>
              {columnTasks.map((task) => {
                const visualIndex = visibleWithoutDragged.findIndex((item) => item.id === task.id);
                const showInsertBefore =
                  isDropTarget &&
                  activeDrag &&
                  task.id !== activeDrag.task.id &&
                  visualIndex === activeDrag.targetVisualIndex;

                return (
                  <View key={task.id} style={{ gap: 8 }}>
                    {showInsertBefore ? (
                      <View
                        style={{
                          height: 3,
                          borderRadius: 2,
                          backgroundColor: theme.colors.accent,
                        }}
                      />
                    ) : null}
                    <TaskCard
                      task={task}
                      canMoveLeft={Boolean(prevColumn)}
                      canMoveRight={Boolean(nextColumn)}
                      leftColumnTitle={prevColumn?.title}
                      rightColumnTitle={nextColumn?.title}
                      isBeingDragged={activeDrag?.task.id === task.id}
                      theme={theme}
                      registerCardRef={registerCardRef}
                      onStartDrag={handleStartDrag}
                      onMoveDrag={handleMoveDrag}
                      onEndDrag={handleEndDrag}
                      onCancelDrag={handleCancelDrag}
                      onMoveLeft={() => {
                        if (!prevColumn) return;
                        void updateTaskMutation.mutateAsync({
                          id: task.id,
                          columnId: prevColumn.id,
                        });
                      }}
                      onMoveRight={() => {
                        if (!nextColumn) return;
                        void updateTaskMutation.mutateAsync({
                          id: task.id,
                          columnId: nextColumn.id,
                        });
                      }}
                      onEdit={() => openEditTaskModal(task)}
                      onChangeSession={() => setSessionPickerTask(task)}
                      onOpenSession={navigation ? openTargetSession : undefined}
                    />
                  </View>
                );
              })}
              {isDropTarget &&
              activeDrag &&
              activeDrag.targetVisualIndex >= visibleWithoutDragged.length ? (
                <View
                  style={{
                    height: 3,
                    borderRadius: 2,
                    backgroundColor: theme.colors.accent,
                  }}
                />
              ) : null}
            </>
          )}
        </ScrollView>
      </View>
    );
  }

  const activeCompactColumnIndex = columns.findIndex((col) => col.id === compactColumnId);
  const activeCompactColumn =
    activeCompactColumnIndex >= 0 ? columns[activeCompactColumnIndex] : columns[0];
  const editingColumnTaskCount = editingColumn
    ? allTasks.filter((task) => task.columnId === editingColumn.id).length
    : 0;

  return (
    <View
      ref={boardRef}
      style={{
        flex: 1,
        backgroundColor: theme.colors.surface0,
        padding: layout.compact ? 12 : 20,
        gap: 12,
      }}
    >
      <BackgroundEffect style={boardQuery.data?.background ?? "none"} theme={theme} />
      {/* Cabeçalho */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
          zIndex: 20,
        }}
      >
        <View style={{ gap: 2 }}>
          <Text style={{ color: theme.colors.foreground, fontSize: layout.compact ? 18 : 20, fontWeight: "700" }}>
            Kanban
          </Text>
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
            {allTasks.length === 1 ? "1 task" : `${allTasks.length} tasks`}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <BackgroundMenu
            value={boardQuery.data?.background ?? "none"}
            onChange={(background) => backgroundMutation.mutate({ background })}
            theme={theme}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setEditingColumn(null);
              setColumnModalOpen(true);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 11,
              paddingVertical: 8,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface1,
            }}
          >
            <Icon name="Columns3" size={14} color={theme.colors.foreground} />
            <Text style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>
              + Coluna
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => openNewTaskModal()}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: theme.colors.accent,
            }}
          >
            <Icon name="Plus" size={15} color={theme.colors.accentForeground} />
            <Text style={{ color: theme.colors.accentForeground, fontSize: 13, fontWeight: "600" }}>
              Nova task
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Board */}
      {layout.compact ? (
        <View style={{ flex: 1, gap: 10 }}>
          <View>
            <ScrollView
              horizontal
              scrollEnabled={!activeDrag && !columnDrag}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {columns.map((column) => {
                const active = activeCompactColumn?.id === column.id;
                const dropHighlight = activeDrag?.targetColumnId === column.id;
                const count = allTasks.filter((task) => task.columnId === column.id).length;
                return (
                  <View
                    key={column.id}
                    ref={(node) => registerColumnRef(column.id, node)}
                  >
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setCompactColumnId(column.id)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 8,
                        borderWidth: dropHighlight ? 2 : 1,
                        borderColor:
                          active || dropHighlight ? theme.colors.accent : theme.colors.border,
                        backgroundColor: active
                          ? theme.colors.accent
                          : dropHighlight
                            ? theme.colors.surface2
                            : theme.colors.surface1,
                      }}
                    >
                      <Text
                        style={{
                          color: active ? theme.colors.accentForeground : theme.colors.foreground,
                          fontSize: 12,
                          fontWeight: "600",
                        }}
                      >
                        {column.title} ({count})
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          </View>

          {activeCompactColumn
            ? renderColumn(
                activeCompactColumn,
                activeCompactColumnIndex >= 0 ? activeCompactColumnIndex : 0,
                true,
              )
            : null}
        </View>
      ) : (
        <ScrollView
          horizontal
          scrollEnabled={!activeDrag && !columnDrag}
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, gap: 12, alignItems: "stretch", paddingBottom: 4 }}
        >
          {columns.map((column, index) => {
            const others = columns.filter((item) => item.id !== columnDrag?.columnId);
            const otherIndex = others.findIndex((item) => item.id === column.id);
            return (
              <Fragment key={column.id}>
                {columnDrag && otherIndex !== -1 && columnDrag.targetIndex === otherIndex ? (
                  <ColumnDropIndicator theme={theme} />
                ) : null}
                {renderColumn(column, index, false)}
              </Fragment>
            );
          })}
          {columnDrag && columnDrag.targetIndex === columns.length - 1 ? (
            <ColumnDropIndicator theme={theme} />
          ) : null}
        </ScrollView>
      )}

      {activeDrag ? <DragGhostCard drag={activeDrag} theme={theme} /> : null}
      <TaskModal
        open={taskModalOpen}
        onOpenChange={setTaskModalOpen}
        task={editingTask}
        defaultColumnId={taskDefaultColumnId}
        defaultSession={NO_SESSION}
        columns={columns}
        theme={theme}
        host={host}
        saving={isSaving}
        onOpenSession={navigation ? openTargetSession : undefined}
        onSave={async (payload) => {
          if (payload.id) {
            await updateTaskMutation.mutateAsync({
              id: payload.id,
              title: payload.title,
              description: payload.description,
              columnId: payload.columnId,
              priority: payload.priority,
              color: payload.color,
              jiraKeys: payload.jiraKeys,
              workspaces: payload.workspaces,
              agent: payload.agent,
            });
          } else {
            await createTaskMutation.mutateAsync({
              title: payload.title,
              description: payload.description,
              columnId: payload.columnId,
              priority: payload.priority,
              color: payload.color,
              jiraKeys: payload.jiraKeys,
              workspaces: payload.workspaces,
              agent: payload.agent,
            });
          }
        }}
        onDelete={async (id) => {
          await deleteTaskMutation.mutateAsync({ id });
        }}
      />

      <SessionPickerModal
        open={Boolean(sessionPickerTask)}
        onOpenChange={(open) => {
          if (!open) setSessionPickerTask(null);
        }}
        taskTitle={pickerTask?.title ?? ""}
        selection={{
          workspaces: pickerTask?.workspaces ?? [],
          agent: pickerTask?.agent ?? null,
        }}
        theme={theme}
        onChange={(selection) => {
          if (!pickerTask) return;
          // Otimista: o modal fica aberto e vários cliques seguidos não se perdem.
          queryClient.setQueryData<KanbanBoard>(boardQueryKey, (current) =>
            current && {
              ...current,
              tasks: current.tasks.map((task) =>
                task.id === pickerTask.id ? { ...task, ...selection } : task,
              ),
            },
          );
          void updateTaskMutation.mutateAsync({ id: pickerTask.id, ...selection });
        }}
      />

      <ColumnModal
        open={columnModalOpen}
        onOpenChange={setColumnModalOpen}
        column={editingColumn}
        columns={columns}
        taskCount={editingColumnTaskCount}
        theme={theme}
        saving={isSaving}
        onCreate={async (payload) => {
          await createColumnMutation.mutateAsync(payload);
        }}
        onUpdate={async (payload) => {
          await updateColumnMutation.mutateAsync(payload);
        }}
        onDelete={async (payload) => {
          await deleteColumnMutation.mutateAsync(payload);
        }}
      />
    </View>
  );
}
