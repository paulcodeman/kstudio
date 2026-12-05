// Run against a local static server: node tests/editor-shortcuts.cjs [URL].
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
        const canvas = page.locator('#window-canvas');
        const widgets = canvas.locator(':scope > [data-name]');
        const count = async n => assert.equal(await widgets.count(), n);
        await page.locator('#properties-panel .element[data-name="Button"]').click();
        await canvas.click({position: {x: 30, y: 30}});
        await count(1);
        const caption = page.locator('#prop_data-caption');
        await caption.focus();
        await caption.fill('Save');
        const text = await caption.inputValue();
        assert.ok(text.length > 1, 'fixture needs a nonempty component caption');
        await caption.evaluate(input => input.setSelectionRange(0, 0));
        await page.keyboard.press('Delete');
        await count(1);
        assert.equal(await caption.inputValue(), text.slice(1));
        await page.keyboard.press('Control+z');
        await count(1);
        assert.equal(await caption.inputValue(), text);
        await page.keyboard.press('Control+a');
        assert.equal(await caption.evaluate(input => input.selectionEnd - input.selectionStart), text.length);
        await caption.blur();
        await page.keyboard.press('Delete');
        await count(0);
        await page.keyboard.press('Control+z');
        await count(1);
        await page.keyboard.press('Control+Shift+z');
        await count(0);
        assert.deepEqual(errors, []);
        console.log('Passed: caption Delete, native undo/select all, canvas Delete/undo/redo.');
    } finally {
        await browser.close();
    }
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
