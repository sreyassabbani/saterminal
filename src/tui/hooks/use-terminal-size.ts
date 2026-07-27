import { useTerminalDimensions } from "@opentui/react";

export type TerminalSize = { width: number; height: number };

export function useTerminalSize(): TerminalSize {
  return useTerminalDimensions();
}
