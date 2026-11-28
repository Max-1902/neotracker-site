const REPO = "Max-1902/neotracker-site";
const WORKFLOW = "pages.yml";
const META_URL = "https://max-1902.github.io/neotracker-site/data/v1/meta.json";
// GitHub's run at :07 makes the data ~30 min old at :37; anything older means it was missed
const MAX_AGE_MINUTES = 50;

async function dataAgeMinutes() {
  try {
    const res = await fetch(`${META_URL}?t=${Date.now()}`, { cf: { cacheTtl: 0 } });
    if (!res.ok) return Infinity;
    const meta = await res.json();
    const age = (Date.now() - Date.parse(meta.generated_at)) / 60000;
    return Number.isFinite(age) ? age : Infinity;
  } catch {
    return Infinity;
  }
}

async function startWorkflow(token) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "neotracker-cron",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  if (res.status !== 204) {
    throw new Error(`GitHub refused to start the workflow: HTTP ${res.status} ${await res.text()}`);
  }
}

export default {
  async scheduled(event, env) {
    const age = await dataAgeMinutes();
    if (age < MAX_AGE_MINUTES) {
      console.log(`Data is ${Math.round(age)} min old; GitHub's schedule worked, nothing to do.`);
      return;
    }
    if (!env.GITHUB_TOKEN) throw new Error("Secret GITHUB_TOKEN is missing.");
    await startWorkflow(env.GITHUB_TOKEN);
    console.log(`Data is ${age === Infinity ? "unreadable" : Math.round(age) + " min old"}; started the workflow.`);
  },
};
