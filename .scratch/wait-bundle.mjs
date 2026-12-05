const url = 'https://frontend-amantiwari201608gmailcoms-projects.vercel.app/';
const oldSrc = 'assets/index-CDQDPTuV.js';
const start = Date.now();
while (Date.now() - start < 240000) {
  const html = await (await fetch(url, { cache: 'no-store' })).text();
  const src = (html.match(/assets\/index-[^"]+\.js/) || [])[0] || '';
  console.log(new Date().toISOString(), src || 'no-script');
  if (src && src !== oldSrc) {
    console.log('NEW');
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 20000));
}
console.log('TIMEOUT');
process.exit(1);
