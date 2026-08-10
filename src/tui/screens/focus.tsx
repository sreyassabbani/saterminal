import { useState } from "react";
import type { Focus } from "@/questions/focus.ts";
import { selectedDomains, toggleDifficulty, toggleDomain, toggleNewOnly, toggleSkill } from "@/questions/focus.ts";
import type { Difficulty, DomainCode, SkillCode } from "@/questions/question.ts";
import { difficulties, difficultyLabels, domains, domainLabels, skillLabels, skillsByDomain } from "@/questions/taxonomy.ts";
import { HorizontalRule, Screen } from "@/tui/components/chrome.tsx";
import { Box, Text } from "@/tui/components/primitives.tsx";
import { useInput } from "@/tui/hooks/use-input.ts";
import { useTerminalSize } from "@/tui/hooks/use-terminal-size.ts";

type FocusPosition = {
  column: number;
  row: number;
};

type FocusRow =
  | { kind: "release"; value: "newest" }
  | { kind: "difficulty"; value: Difficulty }
  | { kind: "domain"; value: DomainCode }
  | { kind: "skill"; value: SkillCode };

type SelectionState = "none" | "partial" | "all";

type FocusColumn = {
  id: "release" | "difficulty" | DomainCode;
  rows: FocusRow[];
};

type VisibleColumn = {
  column: FocusColumn;
  columnIndex: number;
};

type FocusScreenProps = {
  focus: Focus;
  notice?: string;
  onChange: (focus: Focus) => void;
  onStart: () => void;
};

type FocusGridProps = {
  focus: Focus;
  columns: FocusColumn[];
  position: FocusPosition;
  width: number;
};

type FocusGroupProps = {
  focus: Focus;
  column: FocusColumn;
  columnIndex: number;
  position: FocusPosition;
  width: number;
  compact: boolean;
};

type DomainGridProps = {
  focus: Focus;
  columns: VisibleColumn[];
  position: FocusPosition;
  width: number;
};

type FocusChoiceProps = {
  focus: Focus;
  row: FocusRow;
  active: boolean;
  compact?: boolean;
};

export function FocusScreen({ focus, notice, onChange, onStart }: FocusScreenProps) {
  const { width } = useTerminalSize();
  const columns = focusColumns();
  const [position, setPosition] = useState({ column: 0, row: 0 });
  const normalized = { column: Math.min(position.column, columns.length - 1), row: Math.min(position.row, columns[Math.min(position.column, columns.length - 1)].rows.length - 1) };
  useInput((input, key) => {
    if (key.upArrow || input === "k") setPosition((current) => ({ ...current, row: Math.max(0, current.row - 1) }));
    else if (key.downArrow || input === "j") setPosition((current) => ({ ...current, row: Math.min(columns[current.column].rows.length - 1, current.row + 1) }));
    else if (key.tab || key.rightArrow) setPosition((current) => ({ column: (current.column + 1) % columns.length, row: Math.min(current.row, columns[(current.column + 1) % columns.length].rows.length - 1) }));
    else if (key.leftArrow) setPosition((current) => ({ column: (current.column - 1 + columns.length) % columns.length, row: Math.min(current.row, columns[(current.column - 1 + columns.length) % columns.length].rows.length - 1) }));
    else if (input === " ") onChange(toggleRow(focus, columns[normalized.column].rows[normalized.row]));
    else if (key.return) onStart();
  });
  return (
    <Screen title="focus" detail={`${focus.newOnly ? "newest release · " : ""}${focus.skills.length} skills · ${focus.difficulties.join(",")} · ${selectedDomains(focus).length} domains`} footer="j/k move · tab/←/→ group · space toggle · enter start">
      {notice ? <Box marginBottom={1}><Text color="yellow">{notice}</Text></Box> : null}
      <FocusGrid focus={focus} columns={columns} position={normalized} width={width} />
    </Screen>
  );
}

function FocusGrid({ focus, columns, position, width }: FocusGridProps) {
  const [release, difficulty, ...domains] = columns;
  const domainColumns = domains.map((column, index) => ({ column, columnIndex: index + 2 }));

  return (
    <Box flexDirection="column">
      <Text bold color="cyan">Question set</Text>
      <HorizontalRule width={width} />
      <FocusChoices focus={focus} column={release} position={position} columnIndex={0} />
      <HorizontalRule width={width} />
      <Text bold color="cyan">Difficulty</Text>
      <FocusChoices focus={focus} column={difficulty} position={position} columnIndex={1} />
      <HorizontalRule width={width} />
      <Box marginTop={1}>
        <DomainGrid focus={focus} columns={domainColumns} position={position} width={width} />
      </Box>
    </Box>
  );
}

function FocusChoices({ focus, column, position, columnIndex }: { focus: Focus; column: FocusColumn; position: FocusPosition; columnIndex: number }) {
  return (
    <Box flexDirection="column">
      {column.rows.map((row, rowIndex) => (
        <FocusChoice
          key={`${row.kind}-${row.value}`}
          focus={focus}
          row={row}
          active={position.column === columnIndex && position.row === rowIndex}
        />
      ))}
    </Box>
  );
}

function DomainGrid({ focus, columns, position, width }: DomainGridProps) {
  const columnGap = 2;
  const minimumColumnWidth = Math.max(...columns.flatMap((column) => [
    Bun.stringWidth(columnLabel(column.column)),
    ...column.column.rows.map((row) => focusChoiceWidth(row)),
  ]));
  const overviewColumns = Math.min(columns.length, Math.floor((width + columnGap) / (minimumColumnWidth + columnGap)));
  const columnCount = Math.max(1, overviewColumns);
  const visibleColumns: VisibleColumn[] = columnCount > 1
    ? columns
    : [columns[Math.max(0, position.column - 1)]];
  const renderedColumnCount = Math.min(columnCount, visibleColumns.length);
  const columnWidth = Math.floor((width - columnGap * (renderedColumnCount - 1)) / renderedColumnCount);
  const groupRows = chunks(visibleColumns, renderedColumnCount);

  return (
    <Box flexDirection="column">
      {groupRows.map((groupRow, rowIndex) => (
        <Box
          key={groupRow.map(({ column }) => column.id).join("-")}
          columnGap={columnGap}
          marginBottom={rowIndex === groupRows.length - 1 ? 0 : 1}
        >
          {groupRow.map(({ column, columnIndex }) => (
            <FocusGroup
              key={column.id}
              focus={focus}
              column={column}
              columnIndex={columnIndex}
              position={position}
              width={columnWidth}
              compact={columnWidth < minimumColumnWidth}
            />
          ))}
        </Box>
      ))}
    </Box>
  );
}

function FocusGroup({ focus, column, columnIndex, position, width, compact }: FocusGroupProps) {
  return (
    <Box width={width} flexDirection="column">
      <Text bold color="cyan">{columnLabel(column, compact)}</Text>
      {column.rows.map((row, rowIndex) => (
        <FocusChoice
          key={`${row.kind}-${row.value}`}
          focus={focus}
          row={row}
          active={position.column === columnIndex && position.row === rowIndex}
          compact={compact}
        />
      ))}
    </Box>
  );
}

function FocusChoice({ focus, row, active, compact = false }: FocusChoiceProps) {
  const selection = rowSelection(focus, row);
  const color = active ? "yellow" : selection === "all" ? "green" : selection === "partial" ? "yellow" : "gray";
  const indent = row.kind === "skill" ? " " : "";
  return (
    <Text color={color} bold={active}>
      {active ? ">" : " "} {indent}{selectionGlyph(selection)} {focusLabel(row, compact)}
    </Text>
  );
}

function chunks<T>(values: readonly T[], size: number): T[][] {
  return Array.from(
    { length: Math.ceil(values.length / size) },
    (_, index) => values.slice(index * size, (index + 1) * size),
  );
}

function columnLabel(column: FocusColumn, compact = false): string {
  if (column.id === "release") return "Question set";
  if (column.id === "difficulty") return "Difficulty";
  return compact ? column.id : `${column.id}  ${domainLabels[column.id]}`;
}

function focusLabel(row: FocusRow, compact = false): string {
  if (row.kind === "release") return "Newest release only (July)";
  if (row.kind === "difficulty") return `${row.value}  ${difficultyLabels[row.value]}`;
  if (row.kind === "domain") return "All skills";
  return compact ? row.value : `${row.value}  ${skillLabels[row.value]}`;
}

function focusChoiceWidth(row: FocusRow): number {
  const indent = row.kind === "skill" ? 1 : 0;
  return 4 + indent + Bun.stringWidth(focusLabel(row));
}

function focusColumns(): FocusColumn[] {
  return [
    { id: "release", rows: [{ kind: "release", value: "newest" }] },
    { id: "difficulty", rows: difficulties.map((value) => ({ kind: "difficulty", value })) },
    ...domains.map((domain) => ({
      id: domain,
      rows: [
        { kind: "domain" as const, value: domain },
        ...skillsByDomain[domain].map((value) => ({ kind: "skill" as const, value })),
      ],
    })),
  ];
}

function toggleRow(focus: Focus, row: FocusRow): Focus {
  if (row.kind === "release") return toggleNewOnly(focus);
  if (row.kind === "difficulty") return toggleDifficulty(focus, row.value);
  if (row.kind === "domain") return toggleDomain(focus, row.value);
  return toggleSkill(focus, row.value);
}

function rowSelection(focus: Focus, row: FocusRow): SelectionState {
  if (row.kind === "release") return focus.newOnly ? "all" : "none";
  if (row.kind === "difficulty") return focus.difficulties.includes(row.value) ? "all" : "none";
  if (row.kind === "skill") return focus.skills.includes(row.value) ? "all" : "none";
  const selected = skillsByDomain[row.value].filter((skill) => focus.skills.includes(skill)).length;
  if (selected === 0) return "none";
  return selected === skillsByDomain[row.value].length ? "all" : "partial";
}

function selectionGlyph(selection: SelectionState): string {
  if (selection === "all") return "●";
  if (selection === "partial") return "◐";
  return "○";
}
