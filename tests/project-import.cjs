// Run against a local static server: node --test tests/project-import.cjs.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require(process.env.KSTUDIO_PLAYWRIGHT || 'playwright');
const url = new URL(process.env.KSTUDIO_URL || 'http://127.0.0.1:8000/index.htm');
const windowData = name => ({html:'',attrs:{'data-name':name,'data-caption':name},
    style:{width:'300px',height:'230px'},components:[]});
const project = (...names) => ({version:1,windows:names.map(windowData),initElements:names});

async function withPage(run) {
    const browser = await chromium.launch({executablePath:process.env.CHROMIUM_BIN});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:900}});
        const errors = [], dialogs = [];
        page.on('pageerror',error => errors.push(error.message));
        page.on('dialog',async dialog => {dialogs.push(dialog.message()); await dialog.dismiss();});
        await page.route('**/*',route =>
            new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
        await page.goto(url.href);
        const selector = page.locator('#window-selector');
        const canvas = page.locator('#window-canvas');
        async function open(json) {
            const [chooser] = await Promise.all([
                page.waitForEvent('filechooser'),page.locator('#btn-import-trigger').click(),
            ]);
            await chooser.setFiles({
                name:'fixture.kcm',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(json)),
            });
        }
        async function download() {
            const [file] = await Promise.all([
                page.waitForEvent('download'),page.locator('#btn-export').click(),
            ]);
            const chunks = [];
            for await (const chunk of await file.createReadStream()) chunks.push(chunk);
            return JSON.parse(Buffer.concat(chunks).toString('utf8'));
        }
        const current = () => page.locator('#window-background').getAttribute('data-name');
        const count = () => canvas.locator(':scope > [data-name]').count();
        const waitFor = name => page.waitForFunction(
            name => document.getElementById('window-background').getAttribute('data-name') === name,name);
        async function add(x) {
            await page.locator('#properties-panel .element[data-name="Button"]').click();
            await canvas.click({position:{x,y:30}});
        }
        await run({page,errors,dialogs,open,download,selector,current,count,waitFor,add});
    } finally { await browser.close(); }
}

test('invalid later window preserves project, active window, and undo', () => withPage(async f => {
    await f.open(project('OldMain','OldDetails'));
    await f.waitFor('OldMain');
    await f.selector.selectOption('1');
    await f.add(30);
    assert.equal(await f.count(),1);
    const broken = project('Incoming');
    broken.windows.push(null);
    await f.open(broken);
    // Either an import alert or an unhandled exception proves processing finished.
    await Promise.race([
        f.page.waitForEvent('dialog',{timeout:3000}).catch(() => {}),
        f.page.waitForEvent('pageerror',{timeout:3000}).catch(() => {}),
        ...(f.dialogs.length || f.errors.length ? [Promise.resolve()] : []),
    ]);
    assert.equal(f.dialogs.length,1,'an invalid file must show an error');
    assert.match(f.dialogs[0],/Ошибка/);
    assert.deepEqual(f.errors,[]);
    assert.equal(await f.current(),'OldDetails');
    assert.equal(await f.count(),1);
    const after = await f.download();
    assert.deepEqual(after.windows.map(w => w.attrs['data-name']),['OldMain','OldDetails']);
    assert.deepEqual(after.initElements,['OldMain','OldDetails']);
    await f.page.locator('#btn-undo').click();
    assert.equal(await f.count(),0);
}));

test('opening a valid project starts independent undo and redo history', () => withPage(async f => {
    await f.open(project('OldMain'));
    await f.waitFor('OldMain');
    await f.add(30);
    await f.add(170);
    assert.equal(await f.count(),2);
    await f.page.locator('#btn-undo').click();
    assert.equal(await f.count(),1);
    await f.open(project('NewMain','NewDetails'));
    await f.waitFor('NewMain');
    await f.page.locator('#btn-redo').click();
    assert.equal(await f.current(),'NewMain','redo must not resurrect the old project');
    await f.page.locator('#btn-undo').click();
    assert.equal(await f.current(),'NewMain','undo must not resurrect the old project');
    const saved = await f.download();
    assert.deepEqual(saved.windows.map(w => w.attrs['data-name']),['NewMain','NewDetails']);
    assert.deepEqual(saved.initElements,['NewMain','NewDetails']);
    await f.add(30);
    assert.equal(await f.count(),1);
    await f.page.locator('#btn-undo').click();
    assert.equal(await f.count(),0);
    assert.equal(await f.current(),'NewMain');
    assert.deepEqual(f.errors,[]);
}));

test('legacy windows without attrs remain importable and exportable', () => withPage(async f => {
    await f.open({windows:[{html:'',caption:'Legacy',width:'310px'}]});
    await f.page.waitForFunction(() => document.getElementById('window-background')
        .getAttribute('data-caption') === 'Legacy');
    const saved = await f.download();
    assert.equal(saved.windows[0].attrs['data-name'],'Window_1');
    assert.equal(saved.windows[0].attrs['data-caption'],'Legacy');
    assert.equal(saved.windows[0].style.width,'310px');
    assert.deepEqual(f.errors,[]);
}));
