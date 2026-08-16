import { TextAttributes } from "@opentui/core";
import type { BoxProps, SpanProps, TextProps } from "@opentui/react";
import { createContext, useContext, type ReactNode } from "react";

const palette = {
  blue: "#60a5fa",
  cyan: "#22d3ee",
  gray: "#94a3b8",
  green: "#4ade80",
  magenta: "#e879f9",
  red: "#f87171",
  yellow: "#facc15",
} as const;

export type TuiColor = keyof typeof palette;

export function Box(props: BoxProps) {
  return <box flexDirection="row" {...props} />;
}

type StyledTextProps = Omit<TextProps, "fg" | "attributes"> & {
  color?: TuiColor;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
};

const textNesting = createContext(false);

export function Text({ color, bold = false, italic = false, underline = false, strikethrough = false, children, ...props }: StyledTextProps) {
  const nested = useContext(textNesting);
  const attributes = textAttributes({ bold, italic, underline, strikethrough });
  const style = {
    ...(color ? { fg: palette[color] } : {}),
    ...(attributes ? { attributes } : {}),
  };

  if (nested) {
    return <span {...spanProps(props)} {...style}>{children}</span>;
  }

  return (
    <text {...props} {...style}>
      <textNesting.Provider value>{children}</textNesting.Provider>
    </text>
  );
}

function textAttributes({ bold, italic, underline, strikethrough }: { bold: boolean; italic: boolean; underline: boolean; strikethrough: boolean }): number {
  return (bold ? TextAttributes.BOLD : 0)
    | (italic ? TextAttributes.ITALIC : 0)
    | (underline ? TextAttributes.UNDERLINE : 0)
    | (strikethrough ? TextAttributes.STRIKETHROUGH : 0);
}

function spanProps(props: Omit<TextProps, "fg" | "attributes" | "children">): SpanProps {
  const {
    ref: _ref,
    width: _width,
    height: _height,
    wrapMode: _wrapMode,
    truncate: _truncate,
    ...span
  } = props;
  return span;
}

export type { ReactNode };
