// Run against a local static server: node tests/component-names.cjs [URL].
const assert = require('node:assert/strict');
const { chromium } = require(process.env.KSTUDIO_PLAYWRIGHT || 'playwright');

(async () => {
    const url = new URL(process.argv[2] || 'http://127.0.0.1:8000/index.htm');
    const browser = await chromium.launch({executablePath: process.env.CHROMIUM_BIN});
    const errors = [];
    async function open() {
        const page = await browser.newPage({viewport: {width: 1280, height: 900}});
        page.setDefaultTimeout(4500);
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route =>
            new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
        await page.goto(url.href);
        return page;
    }
    const canvas = page => page.locator('#window-canvas');
    const names = page => canvas(page).locator(':scope > [data-name]').evaluateAll(
        items => items.map(el => el.getAttribute('data-name')));
    async function add(page, x = 30, y = 30) {
        await page.locator('#properties-panel .element[data-name="Button"]').click();
        await canvas(page).click({position: {x, y}});
    }
    const copy = page => page.keyboard.press('Control+c');
    const paste = page => page.keyboard.press('Control+v');
    async function addClick(page) {
        await page.locator('label[for="tab-events"]').click();
        await page.locator('#btn-add-event').click();
        const click = page.locator('#event-menu [data-event="click"]');
        await click.click();
        await page.locator('#event-list-items [data-sel-event="click"]').click();
        await page.locator('#btn-edit-code').click();
        await page.locator('#code-textarea').fill('// Test button click');
        await page.locator('#btn-save-code').click();
    }
    async function source(page) {
        await page.locator('#btn-code').click();
        const result = await page.locator('#view-code-text').inputValue();
        await page.locator('#btn-close-viewer').click();
        return result;
    }
    function assertHandlers(code, expected) {
        const names = [...code.matchAll(/void (Button_\d+)_click\([^)]*\)\s*\{/g)].map(m => m[1]).sort();
        assert.deepEqual(names, expected);
    }
    async function downloadProject(page) {
        const [file] = await Promise.all([page.waitForEvent('download'),page.locator('#btn-export').click()]);
        assert.equal(file.suggestedFilename(),'project.kcm');
        const parts = [];
        for await (const part of await file.createReadStream()) parts.push(part);
        return Buffer.concat(parts);
    }
    async function uploadProject(page, bytes) {
        await page.locator('#btn-import-trigger').click({noWaitAfter:true});
        await page.locator('#import-input').setInputFiles({
            name:'project.kcm',mimeType:'application/json',buffer:bytes,
        });
        await canvas(page).locator('[data-name="Button_1"]').waitFor();
    }
    const failures = [];
    const check = async (label, run) => {
        try { await run(); console.log('Passed: ' + label); }
        catch (e) { failures.push(e); console.error(label + ': ' + e.message); }
    };
    try {
        const editor = await open();
        await add(editor);
        await addClick(editor);
        const initial = await downloadProject(editor);
        await check('palette add, keyboard paste and palette add',async () => {
            await canvas(editor).locator('[data-name="Button_1"]').click();
            await copy(editor);
            await paste(editor);
            await add(editor,130,100);
            await addClick(editor);
            assert.deepEqual(await names(editor),['Button_1','Button_2','Button_3']);
            assertHandlers(await source(editor),['Button_1','Button_2','Button_3']);
        });
        await check('fresh editor imports and adds without reusing a name',async () => {
            const editor = await open();
            await uploadProject(editor, initial);
            await add(editor,130,100);
            await addClick(editor);
            assert.deepEqual(await names(editor),['Button_1','Button_2']);
            assertHandlers(await source(editor),['Button_1','Button_2']);
        });
        await check('paste skips the name used by another window',async () => {
            const editor = await open();
            const project=JSON.parse(initial);
            const first=project.windows[0];
            project.windows.push({...first,
                html:first.html.replace('data-name="Button_1"','data-name="Button_2"'),
                attrs:{...first.attrs,'data-name':'Details'},
                components:['Button_2'],
            });
            project.initElements.push('Details');
            await uploadProject(editor,Buffer.from(JSON.stringify(project)));
            const selector=editor.locator('#window-selector');
            await selector.selectOption('1');
            assert.deepEqual(await names(editor),['Button_2']);
            await selector.selectOption('0');
            await canvas(editor).locator('[data-name="Button_1"]').click();
            await copy(editor);
            await paste(editor);
            assert.deepEqual(await names(editor),['Button_1','Button_3']);
            assertHandlers(await source(editor),['Button_1','Button_2','Button_3']);
        });
        assert.deepEqual(errors,[]);
        if (failures.length) assert.fail(failures.length + ' name allocation scenarios failed');
    } finally {
        await browser.close();
    }
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
