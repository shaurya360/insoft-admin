// Isolated quotation fixture. No live accounts, database or customer records.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
const read = p => readFileSync(p,'utf8');
const headers = Object.fromEntries(JSON.parse(read('vercel.json')).headers[0].headers.map(({key,value})=>[key,value]));
const html = read('dist/quotation.html').replace(/<script [^>]*src="js\/(?:pwa|config|pages\/quotation)\.js"[^>]*><\/script>/g,'')
  .replace(/<link(?![^>]*href="css\/)[^>]*>/g,'').replace('</body>','<script src="/check.js"></script></body>');
const test = `
window.addEventListener('load',async () => {
  try {
    document.documentElement.classList.remove('auth-pending');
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
    parent.document.title='Single PDF pending';
    const area = get('#print-area');
    const lines=()=>Array.from(area.querySelectorAll('.terms p'),p=>p.textContent);
    if(lines().length!==4) throw Error('Default terms');
    get('.term-line .remove-term').click();
    set('.term-line:nth-child(2) textarea','Dispatch: 3 working days');
    get('#add-term').click();
    set('.term-line:last-child textarea','Warranty <standard> & support');
    const saved=JSON.parse(JSON.stringify(readTermLines()));
    loadTermLines(saved);
    generatePreview();
    if(lines()[0]!=='1. Dispatch: 3 working days' || lines()[3]!=='4. Warranty <standard> & support') throw Error('Terms round trip');
    get('.term-line:nth-child(2) button').click();
    set('#tc-delivery','4');
    if(!lines()[0].includes('4 day')) throw Error('Restore automatic delivery');
    get('.term-line:first-child button:last-child').click();
    if(lines().length!==5) throw Error('Restore removed term');
    const longText='Service agreement '.repeat(500).trim();
    set('.term-line:last-child textarea',longText);
    const fullText=quotationSheets(area).flatMap(page=>Array.from(page.querySelectorAll('.terms p'),p=>p.textContent)).join('');
    if(fullText!==lines().join('')) throw Error('Long custom terms');
    for(const button of document.querySelectorAll('.remove-term')) button.click();
    if(!get('.terms').hidden || !get('#out-valid').parentElement.hidden) throw Error('Hide terms');
    loadTermLines();
    generatePreview();
    const single = await quotationPDF(area);
    if (single.getNumberOfPages() !== 1) throw Error('Short document');
    const {emailDocument,composeURL}=await import('/js/quotation-email.js');
    const fields={to:'example+demo@example.com',subject:'Quote & GST',body:'First line\\nNext line'};
    const url=new URL(composeURL(fields,true));
    if(url.searchParams.get('to')!==fields.to || url.searchParams.get('su')!==fields.subject ||
       url.searchParams.get('body')!==fields.body || !composeURL(fields,false).startsWith('mailto:')) throw Error('Email fields');
    window.APP_CONFIG={GOOGLE_CLIENT_ID:'mock'};
    let accountPrompt, draftBody, shared;
    window.google={accounts:{oauth2:{initTokenClient:options=>({requestAccessToken:params=>{
      accountPrompt=params.prompt;
      options.callback({access_token:'mock'});
    }})}}};
    const realFetch=window.fetch;
    window.fetch=async (url,options)=>{
      if(url!=='https://gmail.googleapis.com/gmail/v1/users/me/drafts') throw Error('Unexpected endpoint');
      draftBody=JSON.parse(options.body);
      return {ok:true};
    };
    Object.defineProperties(navigator,{canShare:{value:()=>true},share:{value:data=>{shared=data;}}});
    emailDocument({type:'Quotation',reference:'TEST/001',makePDF:async()=>single});
    await new Promise(resolve=>setTimeout(resolve,10));
    get('.email-options input').value=fields.to;
    const buttons=get('.email-actions').querySelectorAll('button');
    await buttons[0].onclick();
    await buttons[1].onclick();
    window.fetch=realFetch;
    if(shared.files[0].type!=='application/pdf' || !shared.files[0].size || accountPrompt!=='select_account') throw Error('Share or account choice');
    const mime=atob(draftBody.message.raw.replaceAll('-','+').replaceAll('_','/'));
    if(!mime.includes('To: '+fields.to) || !mime.includes('filename="Quotation_TEST_001.pdf"') ||
       !mime.includes('JVBERi0') || !get('.email-options a')) throw Error('PDF attachment');
    get('.modal [data-close]').click();
    parent.document.title='Building rows';
    set('#clientName','Example Company');
    set('#clientAddress','Example office, New Delhi');
    for(let n=1;n<45;n++) addItem();
    const names = Array.from(document.querySelectorAll('.item-name'),(field,n)=>{
      field.value='Product '+(n+1)+(n%3===0?' with a multi-line description, technical details, installation and support services':'');
      field.closest('.input-row').querySelector('.item-exgst').value='15000';
      return field.value;
    });
    generatePreview();
    const pages=quotationSheets(area);
    const printed=pages.flatMap(p=>Array.from(p.querySelectorAll('tbody tr'),r=>r.cells[1].textContent));
    if(JSON.stringify(printed)!==JSON.stringify(names)) throw Error('Missing or duplicate rows');
    if(pages.some(p=>p.querySelector('tbody') && !p.querySelector('thead'))) throw Error('Missing header');
    for(const part of ['tfoot','.terms','.sign-off']){
      if(pages.filter(p=>p.querySelector(part)).length!==1) throw Error('Count '+part);
    }
    parent.document.title='Rendering '+pages.length+' pages';
    const pdf=await quotationPDF(area);
    if(pages.length<3 || pdf.getNumberOfPages()!==pages.length) throw Error('Page count');
    const blob=pdf.output('blob');
    if(!blob.size) throw Error('PDF');
    await fetch('/sample',{method:'POST',body:blob});
    set('.item-name','Long item '.repeat(450));
    const long=quotationSheets(area).flatMap(p=>Array.from(p.querySelectorAll('tbody tr'),r=>r.cells[1].textContent)).join('');
    if(long!=='Long item '.repeat(450)+names.slice(1).join('')) throw Error('Long description');
    parent.document.title='PASS';
  } catch (e) {parent.document.title='Failed '+e.message;}
  fetch('/done');
});`;
let release;
const server = http.createServer((req,res)=>{
  if(req.url==='/sample' && req.method==='POST'){
    const chunks=[];
    req.on('data',b=>chunks.push(b));
    req.on('end',()=>{
      mkdirSync('.local-build',{recursive:true});
      writeFileSync('.local-build/quotation-test.pdf',Buffer.concat(chunks));
      res.end();
    });
    return;
  }
  if(['/css/app.css','/css/quotation.css'].includes(req.url))return res.writeHead(200,{'Content-Type':'text/css'}).end(read('dist'+req.url));
  if(req.url==='/hold') {
    const timer=setTimeout(()=>res.end(),24000);
    release=()=>{clearTimeout(timer);res.end();};
    return;
  }
  if(req.url==='/done') {release?.(); return res.end();}
  if(req.url==='/') return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Waiting</title><iframe width="1100" height="900" src="/quote"></iframe><img src="/hold">');
  if(req.url==='/quote') return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':headers['Content-Security-Policy'].replace("frame-ancestors 'none'","frame-ancestors 'self'")}).end(html);
  if(req.url==='/check.js') return res.writeHead(200,{'Content-Type':'application/javascript'}).end(test);
  if(['/js/quotation-email.js','/js/ui.js'].includes(req.url))return res.writeHead(200,{'Content-Type':'application/javascript'}).end(read('dist'+req.url));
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
