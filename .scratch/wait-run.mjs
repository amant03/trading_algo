const sha = '719ef2e8dc06f706f36fa3de2e9fe2ea80c7ee32';
const start = Date.now();
while (Date.now() - start < 420000) {
  const res = await fetch('https://api.github.com/repos/amant03/trading_algo/actions/workflows/deploy.yml/runs?per_page=5', {
    headers: { 'User-Agent': 'macro-wait', Accept: 'application/vnd.github+json' },
  });
  const j = await res.json();
  const run = (j.workflow_runs || []).find((r) => r.head_sha === sha);
  const latest = j.workflow_runs?.[0];
  console.log(
    new Date().toISOString(),
    res.status,
    run ? `${run.status} ${run.conclusion || ''} ${run.html_url}` : `waiting latest ${latest?.head_sha?.slice(0, 7) || 'none'} ${latest?.status || ''} total ${j.total_count ?? ''}`,
  );
  if (run?.status === 'completed') process.exit(run.conclusion === 'success' ? 0 : 2);
  await new Promise((r) => setTimeout(r, 20000));
}
console.log('TIMEOUT');
process.exit(1);
