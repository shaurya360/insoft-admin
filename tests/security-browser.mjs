// Isolated quotation fixture. No live accounts, database or customer records.
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
const read = p => readFileSync(p,'utf8');
const headers = Object.fromEntries(JSON.parse(read('vercel.json')).headers[0].headers.map(({key,value})=>[key,value]));
const html = read('dist/quotation.html').replace(/<script [^>]*src="js\/(?:pwa|config|pages\/quotation)\.js"[^>]*><\/script>/g,'')
  .replace(/<link[^>]*>/g,'').replace('</body>','<img data-html2canvas-ignore="true" src="/hold"><script src="/check.js"></script></body>');
const test = `
window.addEventListener('DOMContentLoaded',async () => {
  try {
    window.onload();
    window.onload=null;
    const get = s=>document.querySelector(s);
    const set = (s,v)=>{get(s).value=v; get(s).dispatchEvent(new Event('input',{bubbles:true}));};
    if (!window.supabase?.createClient || !window.html2pdf) throw Error('CDN loading');
    set('.item-name','A <small>Model</small> & B');
    const cell=get('#table-body tr').cells[1];
    if (cell.children.length || cell.textContent!=='A <small>Model</small> & B') throw Error('Plain text');
    set('.item-exgst','100');
    if (+get('.item-incgst').value!==118) throw Error('GST');
    get('.btn-add').click();
    if (document.querySelectorAll('.item-name').length!==2) throw Error('Add');
    get('.btn-remove').click();
    if (document.querySelectorAll('.item-name').length!==1) throw Error('Remove');
    document.title='PDF pending';
    const pdf = await html2pdf().from(get('#table-body').closest('table')).outputPdf('blob');
    if (!pdf.size) throw Error('PDF');
    document.title='PASS';
  } catch (e) {document.title='Failed '+e.message;}
  fetch('/done');
});`;
let release;
const server = http.createServer((req,res)=>{
  if(req.url==='/hold') {
    const timer=setTimeout(()=>res.end(),12000);
    release=()=>{clearTimeout(timer);res.end();};
    return;
  }
  if(req.url==='/done') {release?.(); return res.end();}
  if(req.url==='/') return res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8'}).end(html);
  if(req.url==='/check.js') return res.writeHead(200,{'Content-Type':'application/javascript'}).end(test);
  if(req.url==='/js/quotation-generator.js') return res.writeHead(200,{'Content-Type':'application/javascript'}).end(read('dist/js/quotation-generator.js'));
  if(req.url==='/logo.jpg') return res.writeHead(200,{'Content-Type':'image/jpeg'}).end(readFileSync('logo.jpg'));
  res.writeHead(404).end();
});
server.listen(0,'127.0.0.1',()=>{
  const browser=spawn(process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ['--headless','--disable-background-networking','--no-first-run','--disable-extensions',
    '--user-data-dir='+path.resolve('.local-build/security-browser'),'--dump-dom','http://127.0.0.1:'+server.address().port],
    {windowsHide:true,timeout:30000});
  let result='';
  browser.stdout.on('data',b=>result+=b);
  browser.stderr.on('data',b=>{if(/CONSOLE|integrity|Content Security/.test(String(b))) console.log(String(b).slice(0,260));});
  browser.on('close',()=>{
    server.close();
    const title=result.match(/<title>(.*?)<\/title>/)?.[1];
    console.log(title);
    if(title!=='PASS')process.exitCode=1;
  });
});
