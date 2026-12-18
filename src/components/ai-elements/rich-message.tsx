import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { math } from "@streamdown/math";
import { Streamdown } from "streamdown";
import type { MessageResponseProps } from "./message";

const plugins = { cjk, code, math };

export default function RichMessage(props: MessageResponseProps) {
  return <Streamdown plugins={plugins} {...props} />;
}
