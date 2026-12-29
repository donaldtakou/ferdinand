import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const temp=mkdtempSync(join(tmpdir(),'ferdinand-reference-seed-'));
assert.ok(temp.startsWith(resolve(tmpdir())+sep));
let child,errors='',port,base;
async function freePort(){const server=net.createServer();await new Promise((ok,no)=>server.listen(0,'127.0.0.1',ok).once('error',no));const value=server.address().port;await new Promise((ok)=>server.close(ok));return value;}
try {
  port=await freePort();base=`http://127.0.0.1:${port}`;
  child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,NODE_ENV:'development',PORT:String(port),SITE_URL:base,DATABASE_PATH:join(temp,'seed.sqlite'),UPLOAD_DIR:join(temp,'uploads')},stdio:['ignore','ignore','pipe']});
  child.stderr.on('data',(chunk)=>{errors+=chunk.toString();});
  let ready=false;
  for(let i=0;i<120;i++){
    if(child.exitCode!==null)throw new Error(`Server exited with ${child.exitCode}. ${errors}`);
    try{if((await fetch(`${base}/api/health`)).ok){ready=true;break;}}catch{}
    await new Promise((resolve)=>setTimeout(resolve,250));
  }
  assert.ok(ready,`Server did not start. ${errors}`);
  const vehicles=await (await fetch(`${base}/api/public/vehicles`)).json();
  const parts=await (await fetch(`${base}/api/public/parts`)).json();
  assert.equal(vehicles.length,2514);
  assert.equal(parts.length,585);
  assert.match(vehicles[0].image,/^https:\/\//);
  assert.equal((await fetch(`${base}/v/${vehicles[0].slug}`)).status,200);
  assert.equal((await fetch(`${base}/p/${parts[0].slug}`)).status,200);
  assert.equal((await fetch(`${base}/catalogue.html`)).status,200);
  console.log(`Seed smoke passed: ${vehicles.length} vehicles, ${parts.length} parts, details and catalogue load.`);
} finally {
  if(child&&child.exitCode===null){child.kill();await Promise.race([new Promise((resolve)=>child.once('exit',resolve)),new Promise((resolve)=>setTimeout(resolve,5000))]);}
  rmSync(temp,{recursive:true,force:true});
}
