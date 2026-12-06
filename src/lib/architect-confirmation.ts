/** Write requests must carry explicit confirmation from the pressed UI control. */
export function needsArchitectConfirmation(action: string, args: Record<string, unknown>): boolean {
  return ["apply_fix", "auto_heal", "bind_persona", "deepen_legacy", "execute_mind_directive", "publish_operator_post"].includes(action)
    && args["confirmed"] !== true;
}