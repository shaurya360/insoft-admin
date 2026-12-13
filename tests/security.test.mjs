import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { publicFiles } from '../scripts/public-files.mjs';

test('site and server expose only approved files', () => {
  const files = fs.readdirSync('dist',{recursive:true})
    .filter(p=>fs.statSync('dist/'+p).isFile()).map(p=>p.replaceAll('\\','/'));
  assert.deepEqual(new Set(files), publicFiles);
  const csp = JSON.parse(fs.readFileSync('vercel.json')).headers[0].headers
    .find(h=>h.key==='Content-Security-Policy').value;
  assert.doesNotMatch(csp.match(/script-src [^;]+/)[0], /unsafe/);
  for(const name of files.filter(x=>x.endsWith('.html'))) {
    const page = fs.readFileSync('dist/'+name,'utf8');
    assert.doesNotMatch(page, /\son[a-z]+="|<script(?![^>]*\bsrc=)/i);
    for(const [,src,attrs] of page.matchAll(/<script[^>]+src="([^"]+)"([^>]*)>/g)) {
      if (src.startsWith('https:')) {
        const hash = attrs.match(/integrity="(sha384-[^"]+)"/)?.[1];
        assert.ok(hash && csp.includes(hash) && attrs.includes('crossorigin="anonymous"'));
      } else assert.ok(publicFiles.has(src), src);
    }
  }
});

test('private, malformed and user keys fail before writing config', () => {
  const jwt = role=>'e30.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.test';
  for(const key of ['sb_secret_example','unrecognized','a.b.c',jwt('service_role'),jwt('authenticated')]) {
    const res=spawnSync(process.execPath,['scripts/build-config.mjs'],{encoding:'utf8',
      env:{...process.env,SUPABASE_URL:'https://example.supabase.co',SUPABASE_ANON_KEY:key}});
    assert.equal(res.status,1);
    assert.match(res.stderr,/must be a publishable key/);
    assert.ok(!res.stderr.includes(key));
  }
});

test('Sheets treats imported fields as literal text', () => {
  const ctx={};
  vm.runInNewContext(fs.readFileSync('google-sheets/VendorSync.gs','utf8'),ctx);
  for(const s of ['=1',' +91 123','@vendor','-5']) assert.equal(ctx.vendorCell(s),"'"+s);
  assert.equal(ctx.vendorCell('Office'),'Office');
});

test('inactivity deadline is shared and enforced on reload and resume', async () => {
  const auth='insoft-admin-auth';
  const map=new Map([[auth,'old']]);
  const handlers={};
  const notice={style:{}};
  globalThis.localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  globalThis.window={addEventListener:(name,fn)=>handlers[name]=fn};
  globalThis.document={...window,createElement:()=>notice,body:{append(){}}};
  const original=globalThis.setInterval;
  try {
    globalThis.setInterval=()=>{};
    const {guardSession,recordActivity}=await import('../js/session.js');
    assert.ok(!map.has(auth));
    map.set(auth,'new');
    recordActivity();
    let expired=0;
    guardSession(()=>expired++);
    assert.equal(expired,0);
    const day = 24 * 60 * 60_000;
    for (const idle of [31 * 60_000, 5 * day, 9 * day]) {
      map.set(auth+'-activity',String(Date.now()-idle));
      handlers.pageshow({type:'pageshow'});
      assert.equal(expired,0);
      assert.equal(notice.hidden,true);
    }
    map.set(auth+'-activity',String(Date.now()-10*day+60_000));
    handlers.focus({type:'focus'});
    assert.equal(notice.hidden,false);
    handlers.keydown({type:'keydown',isTrusted:true});
    assert.equal(notice.hidden,true);
    assert.ok(Number(map.get(auth+'-activity')) > Date.now()-5000);
    map.set(auth+'-activity',String(Date.now()-10*day));
    handlers.pageshow({type:'pageshow'});
    assert.equal(expired,1);
  } finally {
    globalThis.setInterval=original;
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.localStorage;
  }
});
