const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PW || 'playwright');

(async () => {
    const browser = await chromium.launch({executablePath: process.env.CHROME});
    const url = new URL(process.argv[2]);
    async function check(name, run) {
        if (process.env.KSTUDIO_TEST_CASE && process.env.KSTUDIO_TEST_CASE !== name) return;
        const page = await browser.newPage({viewport:{width:1280,height:840},acceptDownloads:true});
        try {
            await page.route('**/*', route =>
                new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
            await page.goto(url.href);
            await run(page);
            console.log(name + ' passed');
        } finally { await page.close(); }
    }
    const undo = page => page.getByRole('button', {name:'Undo',exact:true}).click();
    const redo = page => page.getByRole('button', {name:'Redo',exact:true}).click();
    async function exported(page) {
        const pending = page.waitForEvent('download');
        await page.getByRole('button', {name:'Export project'}).click();
        const file = await pending;
        assert.match(file.suggestedFilename(), /\.kcm$/);
        return JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
    }
    async function addWindow(page, name) {
        page.once('dialog', dialog => dialog.accept(name));
        const select = page.getByRole('combobox', {name:'Select window'});
        await select.selectOption('-1');
        assert.equal(await page.locator('#window-background').getAttribute('data-name'), name);
    }
    const width = page => page.locator('#window-background').evaluate(el => el.getBoundingClientRect().width);
    async function resize(page, dx) {
        const handle = page.locator('.size[style*="ew-resize"]');
        const rect = await handle.boundingBox();
        assert.ok(rect, 'right resize handle');
        const x = rect.x + rect.width / 2;
        const y = rect.y + rect.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y, {steps:4});
        await page.mouse.up();
    }
    try {
        await check('resize', async page => {
            const original = await width(page);
            await resize(page, 24);
            const resized = await width(page);
            assert.ok(resized > original, 'drag should widen the window');
            await undo(page);
            assert.equal(await width(page), original, 'Undo must restore the original width');
            await redo(page);
            assert.equal(await width(page), resized, 'Redo must restore the dragged width');
            assert.equal((await exported(page)).windows[0].style.width, resized + 'px');
        });
        await check('add-window', async page => {
            await addWindow(page, 'SecondForm');
            const added = await exported(page);
            assert.deepEqual(added.windows.map(w => w.attrs['data-name']), ['Window_1','SecondForm']);
            assert.deepEqual(added.initElements, ['Window_1','SecondForm']);
            await undo(page);
            const undone = await exported(page);
            assert.deepEqual(undone.windows.map(w => w.attrs['data-name']), ['Window_1']);
            assert.deepEqual(undone.initElements, ['Window_1'], 'Export must not retain an undone window');
            await redo(page);
            assert.deepEqual(await exported(page), added, 'Redo must restore the same project');
            await undo(page);
            await addWindow(page, 'Replacement');
            const replaced = await exported(page);
            assert.deepEqual(replaced.initElements, ['Window_1','Replacement'], 'Diverged history must not leak the replaced window');
        });
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
