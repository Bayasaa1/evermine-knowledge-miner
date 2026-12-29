import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { math } from "@streamdown/math";
import { useRef, type ComponentProps } from "react";
import { Streamdown } from "streamdown";
import { CopyButton } from "@/components/copy-button";
import type { MessageResponseProps } from "./message";

const plugins = { cjk, code, math };

function CodePre({ children, className, ...props }: ComponentProps<"pre">) {
  const preRef = useRef<HTMLPreElement>(null);
  return (
    <div className="group/code relative my-2">
      <div className="absolute right-2 top-2 z-10 opacity-90 transition-opacity sm:opacity-75 sm:group-hover/code:opacity-100">
        <CopyButton
          getText={() => preRef.current?.innerText ?? ""}
          label="Copy code"
          copiedLabel="Copied"
          className="border border-border/60 bg-background/85 backdrop-blur"
        />
      </div>
      <pre ref={preRef} className={className} {...props}>
        {children}
      </pre>
    </div>
  );
}

const components = { pre: CodePre };

export default function RichMessage(props: MessageResponseProps) {
  return <Streamdown plugins={plugins} components={components} {...props} />;
}
