const {chromium}=require(process.env.PW || 'playwright'),assert=require('node:assert/strict');
const fs=require('node:fs');
const now=()=>performance.now();
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME});try{
 const page=await browser.newPage({viewport:{width:1280,height:840},acceptDownloads:true});
 const url=new URL(process.argv[2]);
 let toolchainRequests=0;
 page.on('request',req=>{if(new URL(req.url()).pathname.endsWith('/kstudio-cmm-data.js'))toolchainRequests++;});
 await page.route('**/*',r=>new URL(r.request().url()).origin!==url.origin?r.abort():r.continue());
 await page.goto(url.href); await page.locator('#window-canvas').click({position:{x:200,y:158}});
 const setTitle=async t=>await page.locator('#prop_data-caption').fill(t);
 const f=page.frameLocator('#emulator-host iframe');
 async function run(label,title,expectCompiler){
   const before=toolchainRequests; const start=now();await page.locator('#btn-run').click();
   await f.locator('#runBtn').waitFor();
   const ready=now();const runtime=page.frames().find(x=>x.url().endsWith('?kstudio-build=cmm'));
   try{await runtime.waitForFunction(title=>window.__app?.sessionManager?.processes?.some(x=>x.emulator?.windowDefined&&x.emulator.windowTitle===title),title,{timeout:16000});}catch(e){console.error('failure',label,await page.locator('#emulator-build-status').textContent(),await f.locator('#log').textContent());throw e;}
   const elapsed=Math.round(now()-start);
   const stats=await runtime.evaluate(()=>{
     const log=document.getElementById('log').textContent;
     return {compiler:log.includes('/c--: Emulation started'),engine:log.match(/app.kex: Emulation started \(([^)]+)\)/)?.[1]};
   });
   assert.equal(stats.compiler,expectCompiler);
   assert.equal(toolchainRequests-before,expectCompiler?1:0);
   console.log(JSON.stringify({label,elapsed_ms:elapsed,iframe_ms:Math.round(ready-start),...stats}));
   await page.getByRole('button',{name:'Close',exact:true}).click();
   await page.waitForFunction(()=>!document.querySelector('#emulator-host iframe'));
 }
 await setTitle('Speed fixture');
 await run('cold','Speed fixture',true);
 await run('unchanged','Speed fixture',false);
 // Optional: serve a local Pages artifact and change only its revision marker.
 const revisionFile=process.env.KSTUDIO_TEST_REVISION_FILE;
 if(revisionFile){
   const original=fs.readFileSync(revisionFile,'utf8');
   const revised=original.replace(/(<meta name="kstudio-cmm-revision" content=")[0-9a-f]{64}/,'$1'+'f'.repeat(64));
   assert.notEqual(revised,original);
   try {
     fs.writeFileSync(revisionFile,revised);
     await run('revision changed','Speed fixture',true);
     await run('unchanged on new revision','Speed fixture',false);
   } finally {fs.writeFileSync(revisionFile,original);}
   await run('original revision restored','Speed fixture',true);
 }
 await setTitle('Speed fixture changed');
 await run('caption edited','Speed fixture changed',true);
 {
   await run('unchanged edited','Speed fixture changed',false);
   const oldRequests=toolchainRequests;
   const pending=page.waitForEvent('download');
   await page.locator('#btn-build').click();
   const exe=await pending;
   assert.equal(fs.readFileSync(await exe.path()).subarray(0,8).toString(),'MENUET01');
   await page.waitForFunction(()=>!document.querySelector('#emulator-host iframe'));
   assert.equal(toolchainRequests,oldRequests);
   console.log('Build after unchanged Run downloaded a valid KEX with no compiler load.');
   await page.evaluate(()=>{window.generateCode=()=> '#include "missing_kstudio_speed_fixture.h"\nvoid main(){}'});
   await page.locator('#btn-run').click();
   await page.locator('#emulator-build-status').filter({hasText:'C-- error:'}).waitFor({timeout:47000});
   assert.equal(await f.locator('#log').textContent().then(s=>s.includes('Started app.kex')),false);
   console.log('Invalid changed source never used the preceding KEX.');
 }
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
