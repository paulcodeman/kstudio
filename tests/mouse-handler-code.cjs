// Run against a local static server: node tests/mouse-handler-code.cjs [URL].
const assert=require('node:assert/strict');
const { chromium }=require(process.env.KSTUDIO_PLAYWRIGHT || 'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
 try {
   const url=new URL(process.argv[2] || 'http://127.0.0.1:8000/index.htm');
   const p=await browser.newPage({viewport:{width:1280,height:900}});
   await p.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
   await p.goto(url.href);
   const edit=p.locator('#prop_data-caption');
   const canvas=p.locator('#window-canvas');
   await p.locator('#properties-panel .element[data-name="Button"]').click();
   await canvas.click({position:{x:40,y:40}});
   await edit.fill('Open');
   await p.locator('#prop_width').fill('208');
   await p.locator('#btn-code').click();
   assert.doesNotMatch(await p.locator('#view-code-text').inputValue(), /_kstudio_mouse_buttons/);
   await p.locator('#btn-close-viewer').click();
   await canvas.locator('[data-name="Button_1"]').click();
   await p.locator('label[for="tab-events"]').click();
   await p.locator('#btn-add-event').click();
   await p.locator('#event-menu [data-event="click"]').click();
   await p.locator('#event-list-items [data-sel-event="click"]').click();
   await p.locator('#btn-edit-code').click();
   await p.locator('#code-textarea').fill('WriteText(40, 100, 0x80, 0x000000, "Button clicked");');
   await p.locator('#btn-save-code').click();
   await p.locator('label[for="tab-components"]').click();
   await p.locator('#btn-code').click();
   const code=await p.locator('#view-code-text').inputValue();
   assert.equal((code.match(/dword _kstudio_mouse_buttons\(\)/g)||[]).length,1);
   assert.match(code,/Button_1_click\(mouse\.x, mouse\.y, _kstudio_mouse_buttons\(\)\);/);
   assert.match(code,/WriteText\(40, 100, 0x80, 0x000000, "Button clicked"\);/);
   console.log('Passed: optional C-- mouse button helper and generated click handler.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
