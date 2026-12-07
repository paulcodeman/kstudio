/*
 * Design-time BoxLib raster for the five native KStudio controls.
 * The generated KEX still calls the real /sys/lib/box_lib.obj. Shared
 * parameters keep dimensions and initial values identical to those calls.
 */
const BOX_VISUAL = {
    ink: 0x000000, white: 0xffffff,
    editHeight: 15, editBorder: 0x8997aa, editLimit: 255,
    checkSize: 13, checkMargin: 5,
    optionSize: 12, optionMargin: 4, optionStep: 18,
    frame: 0x526178, track: 0xe8ebee, progressFill: 0x2875c7, scrollFill: 0xbec9da,
    scrollTotal: 120, scrollPage: 20
};

const STANDALONE_RUN_SKIN = {
    light: 0xf2efec, dark: 0xc5bdb9, innerLight: 0xfcf9f6, innerDark: 0xbbb3af, button: 0x7887a6
};

// The skin is a session preview, not part of project coordinates, source or KEX.
let kstudioTheme = null;

function applyKStudioSkinToRunUrl(url) {
    const id = document.getElementById('kolibri-skin')?.value;
    if (id) url.searchParams.set('kstudio-skin', id);
}

function installKStudioSkinSelector(repaint) {
    const engine = globalThis.KosEmu?.gfx?.kolibriSkin;
    const catalog = globalThis.KosEmu?.assets?.kstudioSkins;
    if (!engine || !Array.isArray(catalog)) return;
    const select = document.getElementById('kolibri-skin');
    if (!select) return;
    const defaultSkin = engine.getDefaultSkin();
    kstudioTheme = defaultSkin;
    const byId = new Map(catalog.map((item, index) => [item.id || String(index), item]));
    byId.forEach((item, id) => select.add(new Option(item.name, id)));
    select.parentElement.hidden = false;
    select.addEventListener('change', () => {
        const item = select.value === '' ? null : byId.get(select.value);
        try {
            kstudioTheme = item ? engine.parseSkinBuffer(
                Uint8Array.from(atob(item.base64), ch => ch.charCodeAt(0)), item.name + '.skn') : defaultSkin;
        } catch (_error) {
            select.value = '';
            kstudioTheme = defaultSkin;
            document.getElementById('status-compiler').textContent = 'Could not load this KolibriOS skin.';
        }
        repaint();
    });
}

function paintKStudioWindowFrame(frame, ctx, client, width, height) {
    if (!kstudioTheme) return;
    const skin = kstudioTheme;
    // Syscall 0 adds one pixel to the requested outer width and height.
    const outerW = width + 9, outerH = height + skin.height + 5;
    frame.style.top = -skin.height + 'px';
    if (frame.width !== outerW) frame.width = outerW;
    if (frame.height !== outerH) frame.height = outerH;
    ctx.clearRect(0, 0, outerW, outerH);
    const fillRect = (x, y, w, h, color) => {
        ctx.fillStyle = '#' + colorHex(color);
        ctx.fillRect(x, y, w, h);
    };
    globalThis.KosEmu.gfx.kolibriSkin.renderSkinChrome({
        fillRect, setPixel(x, y, color) { fillRect(x, y, 1, 1, color); }
    }, skin, client.parentElement.getAttribute('data-caption') || '', outerW, outerH, true);
}

function boxNumber(value, fallback, min, max) {
    const n = parseInt(value, 10);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function boxSingleLine(text, limit = 2048) {
    return Array.from(text.replace(/[\x00-\x1f\x7f]/g, ' ')).slice(0, limit).join('');
}

function boxRadioLabels(element) {
    const labels = (element.getAttribute('data-options') || '').split('|')
        .map(label => boxSingleLine(label.trim(), 100)).filter(Boolean).slice(0, 12);
    return labels.length ? labels : ['Option'];
}

function boxWidgetModel(element, type) {
    const v = BOX_VISUAL;
    const clamp = (n, fallback, min = 0) => boxNumber(n, fallback, min, 32767);
    const x = clamp(element.offsetLeft, 0), y = clamp(element.offsetTop, 0);
    let w = clamp(element.offsetWidth, 140, 4), h = clamp(element.offsetHeight, 16, 4);
    const caption = boxSingleLine(element.getAttribute('data-caption') ??
        (type === 'CheckBox' ? 'Check Box' : ''), type === 'Edit' ? v.editLimit : 2048);
    const value = boxNumber(element.getAttribute('data-value'), type === 'ProgressBar' ? 35 : 0, 0, 100);
    const checked = element.getAttribute('data-checked') === '1';
    const vertical = element.getAttribute('data-orientation') === 'vertical';
    const labels = type === 'RadioGroup' ? boxRadioLabels(element) : [];
    const choice = boxNumber(element.getAttribute('data-value'), 1, 1, labels.length || 1);
    let arrow = 0;
    if (type === 'Edit') {
        w = Math.max(24, w);
        h = v.editHeight;
    } else if (type === 'ScrollBar') {
        const span = Math.max(32, vertical ? h : w);
        const cross = Math.max(12, vertical ? w : h);
        arrow = Math.min(14, cross, Math.floor((span - 10) / 2));
        w = vertical ? cross : span;
        h = vertical ? span : cross;
    }
    const fill = type === 'ProgressBar' && element.style.backgroundColor
        ? parseInt(rgbToHex(element.style.backgroundColor), 16) : v.progressFill;
    return {type, x, y, w, h, caption, value, checked, vertical, labels, choice, arrow, fill};
}

function primitiveWidgetModel(element, type) {
    const source = element.getAttribute('data-caption') ?? element.textContent ?? '';
    const bg = type === 'Shape' ? getComputedStyle(element).backgroundColor :
        element.style.backgroundColor || '#CCCCCC';
    return {
        type, x: element.offsetLeft, y: element.offsetTop,
        w: element.offsetWidth || 50, h: element.offsetHeight || 25,
        caption: boxSingleLine(source),
        fill: parseInt(rgbToHex(bg), 16),
        ink: type === 'Label' ? parseInt(rgbToHex(element.style.color || '#000000'), 16) : 0
    };
}

function colorHex(color) {
    return color.toString(16).padStart(6, '0').toUpperCase();
}

function paintBoxWidget(ctx, m) {
    const v = BOX_VISUAL;
    const {x, y, w, h} = m;
    const css = color => '#' + colorHex(color);
    const rect = (X, Y, W, H, color) => {
        if (W <= 0 || H <= 0) return;
        ctx.fillStyle = css(color);
        ctx.fillRect(X, Y, W, H);
    };
    const text = (X, Y, label, mode = 0, ink = v.ink) => {
        if (!label) return;
        const font = globalThis.KosEmu?.gfx?.kolibriText;
        if (font) {
            ctx.fillStyle = css(ink);
            // Syscall 4 reads CP866 bytes; mode 1 maps them to Unicode glyph indices.
            const bytes = Uint8Array.from(label, ch => font.encodeCp866CodePoint(ch.codePointAt(0)) || 63);
            font.drawKolibriText({setPixel(px, py) { ctx.fillRect(px, py, 1, 1); }},
                X, Y, ink, font.getTextInfo(bytes, false, bytes.length, mode), 1);
        } else {
            // Standalone editor still shows the widget shapes without Pages assets.
            ctx.fillStyle = css(ink);
            ctx.font = mode ? '16px monospace' : '9px monospace';
            ctx.textBaseline = 'top';
            ctx.fillText(label, X, Y);
        }
    };
    if (m.type === 'Shape') {
        rect(x, y, w, h, m.fill);
    } else if (m.type === 'Label') {
        text(x, y, m.caption, 0, m.ink);
    } else if (m.type === 'Button') {
        if (kstudioTheme) {
            const bytes = kstudioTheme.colorTableBytes;
            const colors = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
            globalThis.KosEmu.gfx.kolibriSkin.paintSystemButton(rect, (offset, fallback) =>
                offset + 4 <= colors.byteLength ? colors.getUint32(offset, true) & 0xffffff : fallback,
                1, x, y, w, h, m.fill);
        } else {
            // Unpressed bevel and default system colors of the bundled Run skin.
            const {light, dark, innerLight, innerDark, button} = STANDALONE_RUN_SKIN;
            rect(x, y, w, h, m.fill || button);
            rect(x, y, w, 1, light);
            rect(x, y, 1, h, light);
            rect(x + w - 1, y, 1, h, dark);
            rect(x, y + h - 1, w, 1, dark);
            if (w > 3 && h > 3) {
                rect(x + 1, y + 1, w - 2, 1, innerLight);
                rect(x + 1, y + 1, 1, h - 2, innerLight);
                rect(x + w - 2, y + 1, 1, h - 2, innerDark);
                rect(x + 1, y + h - 2, w - 2, 1, innerDark);
            }
        }
        // Equivalent to DrawCaptButton in the pinned C-- toolchain.
        const centerX = x + Math.floor((w - Array.from(m.caption).length * 8) / 2) + 1;
        const centerY = y + Math.floor(h / 2) - 6;
        const scale = byte => Math.floor(byte * 230 / 255);
        const shadow = (scale(m.fill >> 16 & 255) << 16) |
            (scale(m.fill >> 8 & 255) << 8) | scale(m.fill & 255);
        text(centerX + 1, centerY + 1, m.caption, 1, shadow);
        text(centerX, centerY, m.caption, 1, m.ink);
    } else if (m.type === 'Edit') {
        // BoxLib uses inclusive line endpoints: logical width + 1 pixels.
        rect(x, y, w + 1, h, v.editBorder);
        rect(x + 1, y + 1, w - 1, h - 2, v.white);
        // The generator places the caret at the end of prefilled text.
        // BoxLib scrolls to that caret on the first paint, even before focus.
        const cells = Math.floor((w - 4) / 6);
        text(x + 2, y + 3, Array.from(m.caption).slice(-cells).join(''));
    } else if (m.type === 'CheckBox') {
        const side = v.checkSize;
        rect(x, y, side, side, v.frame);
        rect(x + 1, y + 1, side - 2, side - 2, v.white);
        if (m.checked) rect(x + 2, y + 2, side - 4, side - 4, v.frame);
        text(x + side + v.checkMargin, y + side - 8, m.caption);
    } else if (m.type === 'RadioGroup') {
        const side = v.optionSize;
        m.labels.forEach((label, i) => {
            const Y = y + i * v.optionStep;
            rect(x, Y, side, side, v.frame);
            rect(x + 1, Y + 1, side - 2, side - 2, v.white);
            if (i + 1 === m.choice) rect(x + 3, Y + 3, side - 6, side - 6, v.frame);
            text(x + side + v.optionMargin, Y + 3, label);
        });
    } else if (m.type === 'ProgressBar') {
        const inner = w - 2, filled = Math.floor(inner * m.value / 100);
        rect(x, y, w, h, v.frame);
        rect(x + 1, y + 1, filled, h - 2, m.fill);
        rect(x + 1 + filled, y + 1, inner - filled, h - 2, v.track);
    } else if (m.type === 'ScrollBar') {
        // BoxLib style 2 leaves the arrow regions transparent. The visible
        // track and thumb are one pixel inset on the cross axis.
        const long = m.vertical ? h : w, cross = m.vertical ? w : h;
        const work = long - 2 * m.arrow;
        const thumb = Math.max(10, Math.round(work * v.scrollPage / v.scrollTotal));
        const first = m.arrow + 1;
        const start = first + Math.round((work - thumb) * m.value / (v.scrollTotal - v.scrollPage)) - 1;
        const strip = (from, length, color) => m.vertical
            ? rect(x + 1, y + from, cross - 1, length, color)
            : rect(x + from, y + 1, length, cross - 1, color);
        strip(first, work - 2, v.track);
        strip(start, 1, v.frame);
        strip(start + 1, thumb - 2, v.scrollFill);
        strip(start + thumb - 1, 1, v.frame);
    }
}

function installBoxVisual(canvasRoot) {
    // The overlay is a sibling, not a component: it is never hit-tested,
    // serialized, selected, or mistaken for a widget by the code generator.
    const preview = document.createElement('canvas');
    const ctx = preview.getContext('2d');
    if (!ctx) return;
    preview.id = 'boxlib-preview';
    preview.setAttribute('aria-hidden', 'true');
    const frame = document.createElement('canvas');
    const frameContext = frame.getContext('2d');
    frame.id = 'kolibri-window-frame';
    frame.setAttribute('aria-hidden', 'true');
    frame.hidden = true;
    canvasRoot.after(preview, frame);
    canvasRoot.classList.add('kstudio-boxlib-preview');
    let pending = false;
    const schedule = () => {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
            pending = false;
            const width = canvasRoot.clientWidth, height = canvasRoot.clientHeight;
            if (preview.width !== width) preview.width = width;
            if (preview.height !== height) preview.height = height;
            ctx.clearRect(0, 0, width, height);
            const native = [];
            for (const element of canvasRoot.children) {
                const def = get_component_def(element);
                if (def?.native) native.push(boxWidgetModel(element, def.name));
                else if (hasRunnableComponent(def)) paintBoxWidget(ctx, primitiveWidgetModel(element, def.name));
            }
            // The generated redraw calls BoxLib after the basic controls.
            for (const widget of native) paintBoxWidget(ctx, widget);
            if (frameContext && kstudioTheme) {
                frame.hidden = false;
                const container = canvasRoot.closest('.canvas-container');
                if (container) container.style.setProperty('--kolibri-frame-top', Math.max(0, kstudioTheme.height - 18) + 'px');
                paintKStudioWindowFrame(frame, frameContext, canvasRoot, width, height);
            }
        });
    };
    const updates = new MutationObserver(schedule);
    updates.observe(canvasRoot, {childList:true, subtree:true, attributes:true,
        attributeFilter:['style','class','data-name','data-component-type','data-caption',
          'data-checked','data-options','data-value','data-orientation']});
    updates.observe(canvasRoot.parentElement, {attributes:true, attributeFilter:['data-caption']});
    installKStudioSkinSelector(schedule);
    const sizing = new ResizeObserver(schedule);
    sizing.observe(canvasRoot);
    schedule();
}
