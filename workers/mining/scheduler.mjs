// Scheduled events only. Pages owns authorization, pause gates and atomic leases.
export async function tick(env, send = fetch) {
  const secret = env.MINING_CRON_SECRET;
  if (!secret || /\s/.test(secret)) throw new Error("MINING_CONFIG");
  const result = await send("https://evermind.pages.dev/api/public/cron/resume-mining", {
    method: "POST",
    redirect: "error",
    headers: { Authorization: "Bearer " + secret },
  });
  if (!result.ok) throw new Error("MINING_HTTP_" + result.status);
  const report = await result.json();
  if (report?.ok !== true || report.failed) throw new Error("MINING_BATCH_FAILED");
}

export default {
  async scheduled(_event, env) {
    await tick(env);
  },
};
