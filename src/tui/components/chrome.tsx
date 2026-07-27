import { Box, Text, type ReactNode } from "@/tui/components/primitives.tsx";
import { useTerminalSize } from "@/tui/hooks/use-terminal-size.ts";

const globalShortcuts = "m home · f focus · h history · s stats · p practice · q quit";

type ScreenProps = {
  title: string;
  detail?: ReactNode;
  children: ReactNode;
  footer?: string;
  globalNavigation?: boolean;
};

export function HorizontalRule({ width }: { width: number }) {
  return <Text color="gray">{"─".repeat(Math.max(1, width - 1))}</Text>;
}

export function PaneTitle({ active, children }: { active: boolean; children: string }) {
  return <Text bold color="cyan" underline={active}>{children}</Text>;
}

export function Screen({ title, detail, children, footer, globalNavigation = true }: ScreenProps) {
  const { width } = useTerminalSize();
  const shortcuts = [footer, globalNavigation ? globalShortcuts : undefined].filter(Boolean).join(" · ");
  const renderedDetail = typeof detail === "string"
    ? <Text color="gray">{detail}</Text>
    : detail ?? <Text color="gray">offline</Text>;
  return (
    <Box flexDirection="column" height="100%">
      <Box justifyContent="space-between">
        <Text bold color="cyan">saterminal :: {title}</Text>
        {renderedDetail}
      </Box>
      <Box flexGrow={1} flexDirection="column" paddingTop={1}>{children}</Box>
      <HorizontalRule width={width} />
      <Text color="gray">{shortcuts}</Text>
    </Box>
  );
}
