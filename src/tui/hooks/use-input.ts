import type { KeyEvent } from "@opentui/core";
import { useKeyboard } from "@opentui/react";

export type InputKey = {
  upArrow: boolean;
  downArrow: boolean;
  leftArrow: boolean;
  rightArrow: boolean;
  pageUp: boolean;
  pageDown: boolean;
  return: boolean;
  escape: boolean;
  tab: boolean;
  ctrlD: boolean;
  ctrlU: boolean;
};

export function useInput(handler: (input: string, key: InputKey) => void | boolean): void {
  useKeyboard((event) => {
    const handled = handler(inputText(event), {
      upArrow: event.name === "up",
      downArrow: event.name === "down",
      leftArrow: event.name === "left",
      rightArrow: event.name === "right",
      pageUp: event.name === "pageup",
      pageDown: event.name === "pagedown",
      return: event.name === "return" || event.name === "linefeed",
      escape: event.name === "escape",
      tab: event.name === "tab",
      ctrlD: event.ctrl && event.name === "d",
      ctrlU: event.ctrl && event.name === "u",
    });
    if (handled) event.stopPropagation();
  });
}

function inputText(event: KeyEvent): string {
  if (event.name === "space") return " ";
  if (event.name.length !== 1) return "";
  return event.shift ? event.name.toUpperCase() : event.name;
}
