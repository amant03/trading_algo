const url = 'https://frontend-amantiwari201608gmailcoms-projects.vercel.app/api/macro';
const start = Date.now();
while (Date.now() - start < 240000) {
  const res = await fetch(url, { cache: 'no-store' });
  const text = await res.text();
  console.log(new Date().toISOString(), res.status, text.slice(0, 120).replace(/\s+/g, ' '));
  if (text.trimStart().startsWith('{')) {
    console.log(text.slice(0, 500));
    process.exit(res.status === 200 && text.includes('quotes') ? 0 : 2);
  }
  await new Promise((r) => setTimeout(r, 20000));
}
console.log('TIMEOUT');
process.exit(1);
