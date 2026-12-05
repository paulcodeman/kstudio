// Run against a local static server: node tests/window-code-preview.cjs [URL].
const assert = require('node:assert/strict');
const { chromium } = require(process.env.KSTUDIO_PLAYWRIGHT || 'playwright');

(async () => {
    const url = new URL(process.argv[2] || 'http://127.0.0.1:8000/index.htm');
    const browser = await chromium.launch({executablePath: process.env.CHROMIUM_BIN});
    try {
        const page = await browser.newPage({viewport: {width: 1280, height: 900}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route =>
            new URL(route.request().url()).origin === url.origin ? route.continue() : route.abort());
        await page.goto(url.href);
        const first = {'data-event-create': encodeURIComponent('// Only main create'),
            'data-event-paint': encodeURIComponent('// Only main paint'), data_list_event: '3'};
        const last = {'data-event-paint': encodeURIComponent('// Only summary paint'), data_list_event: '2'};
        const specs = [['Window_1', first], ['Details', {}], ['Summary', last]];
        const project = {
            version: 1,
            initElements: specs.map(([name]) => name),
            windows: specs.map(([name, attributes]) => ({
                html: '', attrs: {'data-name': name, 'data-caption': name, ...attributes},
                style: {width: '300px', height: '230px', background: '#ffffff'}, components: [],
            })),
        };
        await page.locator('#import-input').setInputFiles({
            name: 'three-windows.kcm', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)),
        });
        const selector = page.locator('#window-selector');
        await selector.locator('option', {hasText: 'Details'}).waitFor({state: 'attached'});
        await selector.selectOption('1');
        const activeWindow = page.locator('#window-background');
        const initial = await activeWindow.evaluate(element =>
            Object.fromEntries([...element.attributes].map(a => [a.name, a.value])));
        assert.equal(initial['data-name'], 'Details');
        assert.equal(initial['data-event-create'], undefined);
        assert.equal(initial['data-event-paint'], undefined);

        await page.locator('#btn-code').click();
        const code = await page.locator('#view-code-text').inputValue();
        assert.match(code, /void Window_1_create\(/);
        assert.match(code, /void Window_1_paint\(/);
        assert.match(code, /void Summary_paint\(/);
        assert.doesNotMatch(code, /(?:Details_(?:create|paint)|Summary_create)\(/,
            'generated code must not inherit another window’s events');
        assert.equal(code.match(/Only main create/g)?.length, 1);
        assert.equal(code.match(/Only main paint/g)?.length, 1);
        assert.equal(code.match(/Only summary paint/g)?.length, 1);
        await page.locator('#btn-close-viewer').click();
        const current = await activeWindow.evaluate(element =>
            Object.fromEntries([...element.attributes].map(a => [a.name, a.value])));
        assert.equal(current.id, initial.id);
        assert.equal(current['data-name'], initial['data-name']);
        for (const key of ['data-event-create','data-event-paint','data_list_event']) {
            assert.equal(current[key], initial[key], key);
        }

        const [download] = await Promise.all([
            page.waitForEvent('download'), page.locator('#btn-export').click(),
        ]);
        assert.equal(download.suggestedFilename(), 'project.kcm');
        const chunks = [];
        for await (const chunk of await download.createReadStream()) chunks.push(chunk);
        const exported = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        for (const [i,[name, attributes]] of specs.entries()) {
            assert.equal(exported.windows[i].attrs['data-name'], name);
            for (const key of ['data-event-create','data-event-paint','data_list_event']) {
                assert.equal(exported.windows[i].attrs[key], attributes[key], name + ': ' + key);
            }
        }
        assert.deepEqual(errors, []);
        console.log('Passed: three-window import, isolated preview handlers, and clean .kcm export.');
    } finally {
        await browser.close();
    }
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
