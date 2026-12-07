// Point at a locally served Pages artifact with both coordinated changes.
const {chromium} = require(process.env.PW || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME});const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kstudio-boxlib-'));try{
 const p=await b.newPage({viewport:{width:1280,height:840},acceptDownloads:true});
 const url=new URL(process.argv[2] || 'http://127.0.0.1:8784/kstudio/');
 const errors=[];
 const theme = process.env.KSTUDIO_TEST_SKIN || '';
 await p.route('**/*',r=>{
   const request=r.request(), target=new URL(request.url());
   if (target.origin!==url.origin) return r.abort();
   // Only the later Run iframes see the newer catalog; the open editor retains its original assets.
   if (process.env.KSTUDIO_TEST_GUEST_SKINS && target.pathname.endsWith('/kstudio-skins.js') &&
       request.frame().parentFrame())
     return r.fulfill({path:process.env.KSTUDIO_TEST_GUEST_SKINS,contentType:'text/javascript'});
   return r.continue();
 });
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(url.href);
 // Empty projects must not import BoxLib.
 await p.locator('#btn-code').click();
 assert.doesNotMatch(await p.locator('#view-code-text').inputValue(),/box_lib/);
 await p.locator('#btn-close-viewer').click();
 const palette=p.locator('#properties-panel .element[data-name]');
 const available=['Button','Label','Edit','CheckBox','RadioGroup','Shape','ProgressBar','ScrollBar'];
 const paletteNames=()=>palette.evaluateAll(items=>items.map(e=>e.getAttribute('data-name')));
 assert.deepEqual(await paletteNames(),available);
 assert.deepEqual(await p.locator('#properties-panel .title').allTextContents(),['Standard','Misc']);
 await p.locator('#palette-view-btn').click();
 assert.deepEqual(await paletteNames(),available);
 const oldProject=await p.evaluate(()=>{
   const data=JSON.parse(get_project_json());
   data.windows[0].html='<div data-name="Memo_1" data-caption="Keep this note" style="position:absolute;left:0;top:0;width:288px"></div>';
   return JSON.stringify(data);
 });
 await p.locator('#import-input').setInputFiles({name:'legacy.kcm',mimeType:'application/json',buffer:Buffer.from(oldProject)});
 await p.locator('#window-canvas [data-name="Memo_1"]').waitFor({state:'attached'});

 await p.locator('#window-canvas').click({position:{x:200,y:160}});
 await p.locator('#prop_data-caption').fill('BoxLib runtime');
 const add=async(name,x,y)=>{
   await p.locator('#properties-panel .element[data-name="'+name+'"]').click();
   await p.locator('#window-canvas').click({position:{x,y}});
 };
 await add('CheckBox',24,25);
 await p.locator('#prop_data-caption').fill('Готово');
 await p.locator('#prop_data-name').fill('Toggle');
 await add('CheckBox',108,25);
 await p.locator('#prop_data-caption').fill('Да');
 await p.locator('#prop_data-checked').selectOption('1');
 await add('Edit',24,55);
 await p.locator('#prop_data-caption').fill('abc');
 await add('ProgressBar',24,90);
 await p.locator('#prop_data-value').fill('62');
 await p.locator('#prop_width').fill('132');
 await p.locator('#prop_color_color').fill('#a2388b');
 await add('ScrollBar',24,120);
 await p.locator('#prop_data-value').fill('30');
 await add('ScrollBar',195,36);
 await p.locator('#prop_data-orientation').selectOption('vertical');
 await p.locator('#prop_data-value').fill('40');
 await add('Shape',100,154);
 assert.equal(await p.locator('#prop_width').inputValue(),'40');
 assert.equal(await p.locator('#prop_height').inputValue(),'40');
 assert.equal(await p.locator('#prop_color_hex').inputValue(),'#CCCCCC');
 await add('Shape',24,170);
 await p.locator('#prop_width').fill('64');
 await p.locator('#prop_height').fill('28');
 await p.locator('#prop_color_color').fill('#186ba4');
 await add('Edit',24,145);
 await p.locator('#prop_data-caption').fill('ABCDEFGHIJKL');
 await p.locator('#prop_width').fill('40');
 await add('Edit',160,145);
 await p.locator('#prop_data-caption').fill('ПриветКолибри');
 await p.locator('#prop_width').fill('40');
 await add('Button',218,52);
 assert.equal(await p.locator('#prop_color_hex').inputValue(),'#CCCCCC');
 await p.locator('#prop_data-caption').fill('Старт "А"');
 await p.locator('#prop_width').fill('81');
 await p.locator('#prop_height').fill('29');
 await p.locator('#prop_color_color').fill('#8160be');
 await p.locator('#prop_data-name').fill('StartAction');
 await add('Label',216,101);
 await p.locator('#prop_data-caption').fill('Готово: тест');
 assert.equal(await p.locator('#prop_color_hex').inputValue(),'#000000');
 await p.locator('#prop_color_color').fill('#146b42');
 // The original screenshot showed this strip clipped at the bottom of Run.
 await add('ScrollBar',24,204);
 await p.locator('#prop_data-value').fill('58');
 await add('RadioGroup',210,157);
 await p.locator('#prop_data-options').fill('Первый | Второй | Третий');
 await p.locator('#prop_data-value').fill('1');
 await p.evaluate(()=>{
   document.querySelector('[data-name="StartAction"]').setAttribute('data-event-click',encodeURIComponent('ks_ProgressBar_1.value = 49;\nks_progressbar_draw stdcall (#ks_ProgressBar_1);'));
   document.querySelector('[data-name="Toggle"]').setAttribute('data-event-change',encodeURIComponent('ks_ProgressBar_1.value = 83;\nks_progressbar_draw stdcall (#ks_ProgressBar_1);'));
   document.querySelector('[data-name="Edit_1"]').setAttribute('data-event-change',encodeURIComponent('ks_ProgressBar_1.value = 21;\nks_progressbar_draw stdcall (#ks_ProgressBar_1);'));
   document.querySelector('[data-name="RadioGroup_1"]').setAttribute('data-event-change',encodeURIComponent('ks_ProgressBar_1.value = ks_RadioGroup_1_choice * 10;\nks_progressbar_draw stdcall (#ks_ProgressBar_1);'));
   document.querySelector('[data-name="ScrollBar_2"]').setAttribute('data-event-change',encodeURIComponent('ks_ProgressBar_1.value = 11;\nks_progressbar_draw stdcall (#ks_ProgressBar_1);'));
   document.querySelector('[data-name="ScrollBar_1"]').setAttribute('data-event-change',encodeURIComponent('ks_ProgressBar_1.value = 97;\nks_progressbar_draw stdcall (#ks_ProgressBar_1);'));
 });
 assert.equal(await p.locator('#boxlib-preview').evaluate(el=>getComputedStyle(el).pointerEvents), 'none');
 await p.locator('#btn-code').click();
 const code=await p.locator('#view-code-text').inputValue();
 fs.writeFileSync(path.join(tmp,'generated.c'),code);
 assert.match(code,/Memo: not implemented; omitted from this build/);
 assert.doesNotMatch(code,/DrawBar\(0, 0, 288, 25/);
 assert.match(code,/DrawBar\(104, 152, 40, 40, 0xCCCCCC/);
 assert.match(code,/DrawBar\(24, 168, 64, 28, 0x186BA4/);
 assert.match(code,/ks_box_check ks_Toggle/);
 assert.ok(code.includes('Старт \\"А\\"'));
 assert.match(code,/DrawCaptButton\(216, 56, 81, 29, 100, 0x8160BE/);
 assert.match(code,/WriteText\(216, 104, 0x80, 0x146B42, "Готово: тест"/);
 assert.match(code,/StartAction_click\(/);
 assert.match(code,/ks_progressbar_draw stdcall/);
 await p.locator('#btn-close-viewer').click();
 const project=p.waitForEvent('download');
 await p.locator('#btn-export').click();
 const projectFile=path.join(tmp,'native.kcm');
 await (await project).saveAs(projectFile);
 const exported=JSON.parse(fs.readFileSync(projectFile,'utf8'));
 assert.match(exported.windows[0].html,/data-name="Memo_1" data-caption="Keep this note"/);
 await p.reload();
 await p.locator('#import-input').setInputFiles(path.join(tmp,'native.kcm'));
 await p.locator('#window-canvas [data-name="Toggle"][data-component-type="CheckBox"]').waitFor();
 await p.locator('#btn-code').click();
 assert.equal(await p.locator('#view-code-text').inputValue(),code);
 await p.locator('#btn-close-viewer').click();
 const shapeCapture=[];
 for(const name of ['Shape_1','Shape_2']){
   const child=p.locator('#window-canvas [data-name="'+name+'"]');
   const measured=await child.evaluate(e=>{
     const cs=getComputedStyle(e);
     return {rect:[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight],color:cs.backgroundColor,
       edges:[cs.borderTopWidth,cs.borderRightWidth,cs.borderBottomWidth,cs.borderLeftWidth,cs.borderRadius,cs.backgroundImage]};
   });
   assert.deepEqual(measured.edges,['0px','0px','0px','0px','0px','none']);
   shapeCapture.push([name,...measured.rect,measured.color]);
 }
 const dialog=p.locator('#emulator-dialog');
 const picker=p.locator('#kolibri-skin');
 const themeRuntime=process.env.KSTUDIO_TEST_SKIN !== undefined;
 let expectedSkin;
 if (themeRuntime) {
   await picker.waitFor();
   assert.ok(await picker.locator('option').count()>1);
   if (theme) await picker.selectOption({label:theme});
   const expectedShape=await p.evaluate(()=>({
     height:kstudioTheme.height,
     border:kstudioTheme.colors.workLight,
     name:kstudioTheme.fileName
   }));
   expectedSkin=expectedShape;
   await p.locator('#btn-code').click();
   assert.equal(await p.locator('#view-code-text').inputValue(),code,'Skin must not change generated source');
   await p.locator('#btn-close-viewer').click();
 }
 const downloaded=p.waitForEvent('download',{timeout:45000}).then(d=>({d}),()=>({}));
 await p.locator('#btn-build').click();
 const fail=dialog.locator('#emulator-build-status').filter({hasText:/C-- (error|build timed out)/}).waitFor({timeout:45000}).then(()=>({error:true}),()=>({}));
 const result=await Promise.race([downloaded,fail]);
 if(!result.d){console.log('compiler:',await dialog.locator('#emulator-build-status').textContent());throw new Error('No download')}
 const out=path.join(tmp,'native-controls.kex');await result.d.saveAs(out);
 const bytes=fs.readFileSync(out);assert.equal(bytes.subarray(0,8).toString(),'MENUET01');
 await p.locator('#btn-run').click();
 assert.match(await dialog.locator('#emulator-build-warning').innerText(),/Not included in this build: Memo/);
 const f=p.frameLocator('#emulator-host iframe');
 await f.locator('#runBtn').waitFor();
 const runtime=p.frames().find(x=>new URL(x.url(),url).searchParams.get('kstudio-build')==='cmm');
 try { await runtime.waitForFunction(()=>window.__app?.sessionManager?.processes?.some(x=>x.emulator?.windowDefined&&x.emulator.windowTitle==='BoxLib runtime'),null,{timeout:21000}); }
 catch(e) {console.log('status',await dialog.locator('#emulator-build-status').textContent());console.log('child',await runtime.evaluate(()=>document.querySelector('#log').textContent));throw e;}
 const canvas=f.locator('.workspace-window-canvas').first();
 const packed=(...arr)=>{const a=Buffer.alloc(arr.length*4);arr.forEach((v,i)=>a.writeUInt32LE(v,i*4));return a};
 const at=(...args)=>{const loc=bytes.indexOf(packed(...args));assert.ok(loc>=36);return loc};
 const px=at(62,24,88,132,16,1,0,100,0xE8EBEE,0xA2388B,0x526178);
 const ck=at(24*65536+13,24*65536+13,5,0xFFFFFF,0x526178,0);
 const ed=at(140,24,56,0xFFFFFF,0x9CCAFF);
 const sb=at(24*65536+140,120*65536+16,14,2,120,20,30);
 const sbv=at(192*65536+16,40*65536+105,14,2,120,20,40);
 const text=bytes.readUInt32LE(ed+36);
 const coords={px,ck,sb,sbv,text,ed};
 const readState=({px,ck,sb,sbv,text})=>{
   const e=window.__app?.sessionManager?.processes?.find(p=>p.emulator?.windowTitle==='BoxLib runtime')?.emulator;
   return e && {libs:[...e.loadedDllLibraries.keys()], progress:e.readMem32(px), checked:!!(e.readMem32(ck+28)&2),
     scroll:e.readMem32(sb+24), vertical:e.readMem32(sbv+24), text:e.readCString(text,256)};
 };
 await runtime.waitForFunction(({px})=>window.__app?.sessionManager?.processes?.find(p=>p.emulator?.windowTitle==='BoxLib runtime')?.emulator?.readMem32(px)===62,coords);
 assert.deepEqual(await runtime.evaluate(readState,coords),{
   libs:['/sys/lib/box_lib.obj'],progress:62,checked:false,scroll:30,vertical:40,text:'abc'
 });
 // Compare the design canvas against the guest's framebuffer, excluding its
 // window chrome. The editor overlay itself is transparent above the grid.
 const guest=await runtime.evaluate(()=>{
   const proc=window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime');
   const e=proc.emulator;
   const {x,y}=e.applyWindowOffset(0,0);
   const {width,height,buffer8}=e.surface;
   let raw='';
   for(let i=0;i<buffer8.length;i+=8192) raw+=String.fromCharCode(...buffer8.subarray(i,i+8192));
   proc.renderChrome();
   const chrome=proc.chromeSurface;
   let frame='';
   for (let i=0;i<chrome.imageData.data.length;i+=8192) {
     frame+=String.fromCharCode(...chrome.imageData.data.subarray(i,i+8192));
   }
   return {x,y,width,height,skin:e.skinHeight,rgba:btoa(raw),frame:btoa(frame),
     actualBorder:e.getUiColor(12,0),path:e.skinPath};
 });
 const editorClient=await p.locator('#window-canvas').evaluate(e=>[e.clientWidth,e.clientHeight]);
 assert.deepEqual([guest.width-9,guest.height-guest.skin-5],editorClient);
 if (themeRuntime) {
   assert.equal(guest.skin,expectedSkin.height);
   assert.equal(guest.actualBorder,expectedSkin.border);
   assert.match(guest.path,theme ? /kstudio[.]skn/i : /default[.]skn/i);
   const preview=await p.locator('#kolibri-window-frame').evaluate(c=>{
     const src=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
     let raw='';
     for(let i=0;i<src.length;i+=8192)raw+=String.fromCharCode(...src.subarray(i,i+8192));
     return {w:c.width,h:c.height,data:btoa(raw)};
   });
   assert.deepEqual([preview.w,preview.h],[guest.width,guest.height],'Outer dimensions of the native frame');
   // Chromium RGB reads back zeros where canvas alpha is zero; guest's chrome does likewise.
   if(preview.data!==guest.frame) {
     const a=Buffer.from(preview.data,'base64'),b=Buffer.from(guest.frame,'base64');
     const diffs=[]; let count=0;
     for(let i=0;i<a.length;i+=4) if(!a.subarray(i,i+4).equals(b.subarray(i,i+4))) {
       count++;
       if(diffs.length<8)diffs.push([i/4%preview.w,Math.floor(i/4/preview.w),[...a.subarray(i,i+4)],[...b.subarray(i,i+4)]]);
     }
     assert.fail(JSON.stringify({theme,count,diffs}));
   }
   console.log('Native chrome matches:', expectedSkin.name, guest.skin, 'px');
 }
 const differences=await p.evaluate(async ({guest,shapeCapture})=>{
   const native=document.createElement('canvas');
   native.width=guest.width; native.height=guest.height;
   const source=native.getContext('2d');
   source.putImageData(new ImageData(Uint8ClampedArray.from(atob(guest.rgba),c=>c.charCodeAt(0)),guest.width,guest.height),0,0);
   const overlay=document.querySelector('#boxlib-preview');
   if (!globalThis.KosEmu?.gfx?.kolibriText || !overlay) throw new Error('Shared font or native preview missing');
   const design=document.createElement('canvas');
   design.width=overlay.width; design.height=overlay.height;
   const target=design.getContext('2d');target.fillStyle='#fff';target.fillRect(0,0,design.width,design.height);
   target.drawImage(overlay,0,0);
   const shapeRegions=[];
   for(const [name,x,y,w,h,color] of shapeCapture){
     target.fillStyle=color;
     target.fillRect(x,y,w,h);
     shapeRegions.push([name,x,y,w,h]);
   }
   const components=[['legacy Memo strip',4,4,180,16],...shapeRegions,['checkbox',24,24,66,15],['checked',108,24,42,15],['edit',24,56,141,15],['progress',24,88,132,16],
     ['long Latin edit',24,144,41,15],['long Cyrillic edit',160,144,41,15],['button',216,56,81,29],['label',216,104,72,9],
     ['bottom scrollbar',24,204,140,16],['horizontal',24,120,140,16],['vertical',192,40,16,105],['radio',208,160,63,38]];
   return components.map(([name,x,y,w,h])=>{
     const rendered=source.getImageData(guest.x+x,guest.y+y,w,h).data;
     const editor=target.getImageData(x,y,w,h).data;
     let count=0; const examples=[];
     for(let i=0;i<rendered.length;i+=4){
       if(rendered[i]!==editor[i]||rendered[i+1]!==editor[i+1]||rendered[i+2]!==editor[i+2]){
         count++;
         if(examples.length<5)examples.push([x+(i/4)%w,y+Math.floor(i/4/w),...editor.slice(i,i+3),...rendered.slice(i,i+3)]);
       }
     }
     return {name,count,examples};
   });
 },{guest,shapeCapture});
 assert.deepEqual(differences.filter(e=>e.count),[],JSON.stringify(differences));
 console.log('Pixel-perfect match against the guest:',differences.map(x=>x.name).join(', '));


 const dy=guest.skin-24;
 await canvas.click({position:{x:33,y:54+dy}});
 await runtime.waitForFunction(({px,ck})=>{const e=window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime').emulator;return e.readMem32(px)===83 && (e.readMem32(ck+28)&2)},coords,{timeout:3500});
 await canvas.click({position:{x:55,y:86+dy}});
 await p.waitForTimeout(150);
 await p.keyboard.press('End');
 await p.keyboard.type('z',{delay:120});
 await runtime.waitForFunction(({px,text})=>{const e=window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime').emulator;return e.readMem32(px)===21 && e.readCString(text,256)==='abcz'},coords,{timeout:3500});
 const bounds=await canvas.boundingBox();
 await p.mouse.move(bounds.x+76,bounds.y+152+dy);await p.mouse.down();
 await p.mouse.move(bounds.x+130,bounds.y+152+dy,{steps:10});await p.mouse.up();
 await runtime.waitForFunction(({px,sb})=>{const e=window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime').emulator;return e.readMem32(px)===97 && e.readMem32(sb+24)>30},coords,{timeout:3500});
 await p.mouse.move(bounds.x+205,bounds.y+110+dy);await p.mouse.down();
 await p.mouse.move(bounds.x+205,bounds.y+142+dy,{steps:10});await p.mouse.up();
 await runtime.waitForFunction(({px,sbv})=>{const e=window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime').emulator;return e.readMem32(px)===11 && e.readMem32(sbv+24)>40},coords,{timeout:3500});
 console.log('After native click, typing and both scrollbars:',await runtime.evaluate(readState,coords));
 await canvas.click({position:{x:217,y:202+dy}});
 await runtime.waitForFunction(({px})=>window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime').emulator.readMem32(px)===20,coords,{timeout:3500});
 console.log('Second option selected; change handler received choice 2.');
 await canvas.click({position:{x:242,y:91+dy}});
 await runtime.waitForFunction(({px})=>window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime').emulator.readMem32(px)===49,coords,{timeout:3500});
 console.log('Renamed button with custom caption dispatched its Click handler.');
 await p.getByRole('button',{name:'Close',exact:true}).click();

 await p.locator('#btn-emulator').click();
 const saved=p.frameLocator('#emulator-host iframe');
 await saved.locator('#fsRootStatus').filter({hasText:'builtin-kolibri-root'}).waitFor();
 await saved.locator('#fileInput').setInputFiles(out);
 await saved.locator('#runBtn').click();
 const manual=p.frames().find(x=>new URL(x.url(),url).searchParams.get('kstudio-run')==='1');
 await manual.waitForFunction(()=>window.__app?.sessionManager?.processes?.some(x=>x.emulator?.windowTitle==='BoxLib runtime' && x.emulator.loadedDllLibraries.has('/sys/lib/box_lib.obj')));
 if (themeRuntime) {
   const manualSkin=await manual.evaluate(()=>{
     const e=window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime').emulator;
     return [e.skinHeight,e.getUiColor(12,0),e.skinPath];
   });
   assert.deepEqual(manualSkin,[guest.skin,guest.actualBorder,guest.path], 'Run .kex uses the same theme as Run');
 }
 await saved.locator('.workspace-window-canvas').first().click({position:{x:242,y:91+dy}});
 await manual.waitForFunction(({px})=>window.__app.sessionManager.processes.find(p=>p.emulator?.windowTitle==='BoxLib runtime').emulator.readMem32(px)===49,coords,{timeout:3500});
 console.log('Downloaded KEX runs from the separate file picker and dispatches Button Click.');
 assert.deepEqual(errors,[]);
 console.log('Built and ran',bytes.length);
 }finally{await b.close();fs.rmSync(tmp,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
