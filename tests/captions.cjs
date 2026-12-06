// Run against a local static server: node tests/captions.cjs [URL].
const assert = require('node:assert/strict');
const { chromium } = require(process.env.KSTUDIO_PLAYWRIGHT || 'playwright');

(async () => {
    const url = new URL(process.argv[2] || 'http://127.0.0.1:8000/index.htm');
    const browser = await chromium.launch({executablePath: process.env.CHROMIUM_BIN});
    const errors = [];
    async function open() {
        const page = await browser.newPage({viewport: {width: 1280, height: 900}});
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route =>
            new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
        await page.goto(url.href);
        return page;
    }
    const caption = page => page.locator('#prop_data-caption');
    const selector = page => page.locator('#window-selector');
    const canvas = page => page.locator('#window-canvas');
    async function add(page, type, x, y) {
        await page.locator('#properties-panel .element[data-name="'+type+'"]').click();
        await canvas(page).click({position: {x,y}});
    }
    async function source(page) {
        await page.locator('#btn-code').click();
        const code = await page.locator('#view-code-text').inputValue();
        await page.locator('#btn-close-viewer').click();
        return code;
    }
    async function download(page) {
        const [file] = await Promise.all([page.waitForEvent('download'),page.locator('#btn-export').click()]);
        const chunks = [];
        for await (const chunk of await file.createReadStream()) chunks.push(chunk);
        return Buffer.concat(chunks);
    }
    async function upload(page, bytes) {
        await page.locator('#import-input').setInputFiles({
            name:'project.kcm',mimeType:'application/json',buffer:bytes,
        });
        await canvas(page).locator('[data-name="Button_1"]').waitFor();
    }
    function line(code, func, literal, tail = '') {
        assert.ok(code.split('\n').some(row => row.includes(func+'(') && row.endsWith(literal+tail+');')),
            'Expected '+func+' with '+literal+'\n'+code);
    }
    try {
        const page = await open();
        await caption(page).fill('Save as');
        line(await source(page), 'DefineAndDrawWindow', '"Save as"', ', 0');
        await caption(page).fill('Save "as"');
        if (process.env.KSTUDIO_BASELINE) {
            line(await source(page), 'DefineAndDrawWindow', String.raw`"Save \"as\""`, ', 0');
            return;
        }
        await add(page, 'Button', 30, 30);
        await caption(page).fill(String.raw`Save "as" C:\new\report`);
        await add(page, 'Label', 30, 85);
        await add(page, 'GroupBox', 132, 130);
        await caption(page).fill('Группа "А"');
        page.once('dialog', dialog => dialog.accept('Details'));
        await selector(page).selectOption('-1');
        await caption(page).fill(String.raw`Details "\server\docs"`);
        await selector(page).selectOption('0');

        const expected = [
            ['DefineAndDrawWindow', String.raw`"Save \"as\""`, ', 0'],
            ['DefineAndDrawWindow', String.raw`"Details \"\\server\\docs\""`, ', 0'],
            ['DrawCaptButton', String.raw`"Save \"as\" C:\\new\\report"`],
            ['WriteText', String.raw`"Группа \"А\""`],
        ];
        for (const args of expected) line(await source(page), ...args);

        // A legacy .kcm can contain label text with line breaks (the input is single-line).
        const old = JSON.parse(await download(page));
        old.windows[0].html = old.windows[0].html.replace(/(<[^>]*data-name="Label_1"[^>]*>)Label/,
            '$1Label "one"<br>two');
        const reopened = await open();
        await upload(reopened,Buffer.from(JSON.stringify(old)));
        const after = await source(reopened);
        for (const args of expected) line(after, ...args);
        line(after, 'WriteText', String.raw`"Label \"one\"\ltwo"`);
        const roundtrip=JSON.parse(await download(reopened));
        assert.equal(roundtrip.windows[0].attrs['data-caption'], 'Save "as"');
        assert.equal(roundtrip.windows[1].attrs['data-caption'], String.raw`Details "\server\docs"`);
        assert.equal(old.windows[0].html,roundtrip.windows[0].html);
        assert.deepEqual(errors,[]);
        console.log('Passed: caption controls, both windows, component fallbacks and .kcm round-trip.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
