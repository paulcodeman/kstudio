const EVENT_ARGS = {
    click: 'dword x, dword y, dword buttons',
    dblclick: 'dword x, dword y, dword buttons',
    change: '',
    timer: 'dword timer_id',
    create: '',
    close: '',
    paint: '',
    execute: '',
    active: '',
    deactive: '',
    show: '',
    hide: '',
    closequery: '',
    formsubmit: '',
    error: '',
    scroll: '',
    select: '',
    selectdialog: '',
    starttrack: '',
    endtrack: '',
    hotspotclick: 'dword x, dword y',
    hotspotcovered: 'dword x, dword y',
    mouseenter: 'dword x, dword y',
    mouseleave: 'dword x, dword y',
    mousemove: 'dword x, dword y',
    mousedown: 'dword x, dword y, dword buttons',
    mouseup: 'dword x, dword y, dword buttons',
    mousewheel: 'dword delta',
    keydown: 'dword keycode, dword scancode',
    keypress: 'dword keycode, dword scancode',
    keyup: 'dword keycode, dword scancode',
    resize: 'dword w, dword h'
};

function rgbToHex(rgb) {
    if (!rgb) return 'FFFFFF';
    if (rgb[0] === '#') return rgb.slice(1).toUpperCase();
    const m = rgb.match(/^rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
        return ((1 << 24) + (parseInt(m[1]) << 16) + (parseInt(m[2]) << 8) + parseInt(m[3])).toString(16).slice(1).toUpperCase();
    }
    return 'FFFFFF';
}

function applyWindowData(data) {
    if (!data) return;
    S.addwinelm.innerHTML = data.html || '';
    for (const key in data.attrs) {
        if (data.attrs[key]) S.win.setAttribute(key, data.attrs[key]);
        else S.win.removeAttribute(key);
    }
    const s = data.style || {};
    S.win.style.width = s.width || '300px';
    S.win.style.height = s.height || '230px';
    S.win.style.background = s.background || '#ffffff';
    S.addwinelm.style.width = (parseInt(S.win.style.width) - 2) + 'px';
    S.addwinelm.style.height = (parseInt(S.win.style.height) - 2) + 'px';
    set_element_defunc(S.addwinelm);
}

function argsToString(eventName) {
    return EVENT_ARGS[eventName] || '';
}

function collectEvents(element, componentName) {
    const componentDef = get_component_def(element);
    const eventList = componentDef ? componentDef.events : WINDOW_EVENTS;
    const events = [];
    for (const eventName of eventList) {
        const attr = event_attr_name(eventName);
        const code = element.getAttribute(attr);
        if (code !== null) {
            events.push({
                name: componentName,
                event: eventName,
                code: decodeURIComponent(code)
            });
        }
    }
    return events;
}

function generateDrawCode(element, componentName, btnId) {
    const componentDef = get_component_def(element);
    if (!componentDef || componentDef.system) return '';

    const x = parseInt(element.offsetLeft) || 0;
    const y = parseInt(element.offsetTop) || 0;
    const w = parseInt(element.offsetWidth) || 50;
    const h = parseInt(element.offsetHeight) || 25;
    const caption = boxString(boxSingleLine(element.getAttribute('data-caption') ?? element.textContent ?? ''));
    const bgColor = componentDef.name === 'Shape' ? getComputedStyle(element).backgroundColor :
        element.style.background || '#CCCCCC';
    const hexColor = rgbToHex(bgColor);
    const textColor = componentDef.name === 'Label' ? rgbToHex(element.style.color || '#000000') : '000000';

    switch (componentDef.name) {
        case 'Button':
            return `\tDrawCaptButton(${x}, ${y}, ${w}, ${h}, ${btnId}, 0x${hexColor}, 0x${textColor}, ${caption});\n`;
        case 'Label':
            return `\tWriteText(${x}, ${y}, 0x80, 0x${textColor}, ${caption});\n`;
        case 'Shape':
            return `\tDrawBar(${x}, ${y}, ${w}, ${h}, 0x${hexColor});\n`;
        default:
            return '';
    }
}

// Layouts follow KolibriOS BoxLib and its C--/C_Layer examples. Imported
// function pointers are resolved from the guest OS, never bundled in a KEX.
const BOX_LAYOUTS = {
    ks_box_edit: 'dword width, x, y, bg, selection, focusColor, border, ink, limit, text, focusLink, flags, size, pos, offset, cursorX, cursorY, shift, previousShift, height, charWidth;',
    ks_box_check: 'dword xw, yh, margin, bg, border, ink, text, flags, textWidth;',
    ks_box_option: 'dword selected; word x, y; dword margin, size, bg, border, ink, text, length, flags;',
    ks_box_progress: 'dword value, x, y, width, height, style, minimum, maximum, bg, fill, border;',
    ks_box_scroll: 'word width, x, height, y; dword arrow, style, total, page, position, bg, fill, border, redraw; word delta, delta2, redrawW, redrawX, redrawH, redrawY; dword mousePos, mousePos2, mouseKeys, runSize, position2, workSize, allRedraw, arrowOffset;'
};

function boxString(value) {
    return '"' + value.replace(/["\\]/g, c => '\\' + c).replace(/[\x00-\x1f\x7f]/g, ' ') + '"';
}

function boxWidget(element, def, number, windowIndex, componentName, hasChange, box) {
    const name = /^[A-Za-z_][A-Za-z_0-9]*$/.test(componentName)
        ? 'ks_' + componentName : 'ks_control_' + windowIndex + '_' + number;
    const v = BOX_VISUAL;
    const {x, y, w, h, caption, value, checked, labels, choice, vertical, arrow, fill} =
        boxWidgetModel(element, def.name);
    const change = hasChange ? componentName + '_change();' : '';
    const api = name => {
        box.imports.add(name);
        return 'ks_' + name;
    };
    const declare = (type, fields) => {
        box.types.add(type);
        box.data.push(type + ' ' + name + ' = {' + fields.join(', ') + '};');
    };
    const call = (fn, extra = '') => api(fn) + ' stdcall (#' + name + extra + ');';
    const onChanged = (before, update, after) => !hasChange
        ? '\t' + update + '\n'
        : '\t' + before + '\n\t' + update + '\n\tif (' + after + ') ' + change + '\n';

    if (def.name === 'Edit') {
        const focus = 'ks_edit_focus_' + windowIndex;
        if (!box.focus.has(focus)) {
            box.focus.add(focus);
            box.data.push('dword ' + focus + ' = 0;');
        }
        // BoxLib may use one extra byte beyond the terminating zero.
        const initial = caption;
        box.data.push('char ' + name + '_text[' + (v.editLimit + 2) + '] = ' + boxString(initial) + ';');
        declare('ks_box_edit', [w, x, y, v.white, '0x9CCAFF',
            '0x3268AD', v.editBorder, v.ink, v.editLimit, '#' + name + '_text', '#' + focus,
            0, initial.length, initial.length, 0, 0, 0, 0, 0, 0, 0]);
        const keyUpdate = call('edit_box_key_safe', ', _key_raw');
        let key = '\t' + keyUpdate + '\n';
        if (hasChange) {
            const previous = name + '_previous';
            box.data.push('char ' + previous + '[' + (v.editLimit + 2) + '];');
            key = onChanged('strcpy(#' + previous + ', #' + name + '_text);', keyUpdate,
                'strcmp(#' + previous + ', #' + name + '_text) != 0');
        }
        return {draw: '\t' + call('edit_box_draw') + '\n', mouse: '\t' + call('edit_box_mouse') + '\n', key};
    }
    if (def.name === 'CheckBox') {
        box.data.push('char ' + name + '_label[] = ' + boxString(caption) + ';');
        const flags = checked ? 10 : 8;
        declare('ks_box_check', [x * 65536 + v.checkSize, y * 65536 + v.checkSize, v.checkMargin, v.white,
            v.frame, v.ink, '#' + name + '_label', flags, 0]);
        return {init: '\t' + call('init_checkbox2') + '\n', draw: '\t' + call('check_box_draw2') + '\n',
            mouse: onChanged('ks_box_before = ' + name + '.flags;', call('check_box_mouse2'),
                name + '.flags != ks_box_before')};
    }
    if (def.name === 'RadioGroup') {
        const selection = name + '_selected';
        const chosen = name + '_choice';
        const options = name + '_options';
        box.data.push('dword ' + selection + ';', 'dword ' + chosen + ' = ' + choice + ';');
        const items = labels.map((label, n) => {
            const item = name + '_option_' + (n + 1);
            const text = item + '_label';
            box.data.push('char ' + text + '[] = ' + boxString(label) + ';');
            box.types.add('ks_box_option');
            box.data.push('ks_box_option ' + item + ' = {#' + selection + ', ' + x + ', ' + (y + n * v.optionStep) +
                ', ' + v.optionMargin + ', ' + v.optionSize + ', ' + v.white + ', ' + v.frame + ', 0x80000000, #' + text + ', ' + label.length + ', 0};');
            return '#' + item;
        });
        box.data.push('dword ' + options + '[] = {' + items.join(', ') + ', 0};');
        const draw = api('option_box_draw') + ' stdcall (#' + options + ');';
        const mouse = api('option_box_mouse') + ' stdcall (#' + options + ');';
        const indexLookup = items.map((item, n) => '\t\tif (' + selection + ' == ' + item + ') ' + chosen + ' = ' + (n + 1) + ';\n').join('');
        return {init: '\t' + selection + ' = ' + items[choice - 1] + ';\n',
            draw: '\t' + draw + '\n',
            mouse: '\tks_box_before = ' + selection + ';\n\t' + mouse + '\n\tif (' + selection + ' != ks_box_before) {\n' +
                indexLookup + '\t\t' + draw + '\n' + (change ? '\t\t' + change + '\n' : '') + '\t}\n'};
    }
    if (def.name === 'ProgressBar') {
        declare('ks_box_progress', [value, x, y, w, h, 1, 0, 100, v.track, fill, v.frame]);
        return {draw: '\t' + call('progressbar_draw') + '\n'};
    }
    if (def.name === 'ScrollBar') {
        const axis = vertical ? 'v' : 'h';
        // Position has range 0..total-page (100 here).
        declare('ks_box_scroll', [w, x, h, y, arrow, 2, v.scrollTotal, v.scrollPage, value,
            v.track, v.scrollFill, v.frame, ...Array(15).fill(0)]);
        return {draw: '\t' + call('scrollbar_' + axis + '_draw') + '\n',
            mouse: onChanged('ks_box_before = ' + name + '.position;', call('scrollbar_' + axis + '_mouse'),
                name + '.position != ks_box_before')};
    }
    return {};
}

function boxHeader(box) {
    if (!box.imports.size) return '';
    let code = '/* Native controls from the KolibriOS system volume. */\n';
    for (const type of box.types) code += 'struct ' + type + ' { ' + BOX_LAYOUTS[type] + ' };\n';
    code += box.data.join('\n') + '\n';
    for (const name of box.imports) code += 'dword ks_' + name + ';\n';
    code += 'dword ks_box_missing;\n';
    code += `dword ks_box_symbol(dword table, label)
{
    while (DSDWORD[table]) {
        if (strcmp(DSDWORD[table], label) == 0) return DSDWORD[table + 4];
        table += 8;
    }
    return 0;
}
void ks_box_load()
{
    dword table = @LoadLibrary("/sys/lib/box_lib.obj");
    ks_box_missing = 1;
    if (!table) return;
`;
    for (const name of box.imports) {
        code += '\tks_' + name + ' = ks_box_symbol(table, "' + name + '");\n';
        code += '\tif (!ks_' + name + ') return;\n';
    }
    // These controls do not use BoxLib's allocator-dependent APIs.
    return code + '\tks_box_missing = 0;\n}\n\n';
}

function generateWindowCode(i, winData, isMain, box, omitted) {
    const wName = win_name(winData) || 'Window_' + (i + 1);
    const s = winData.style || {};
    const winW = parseInt(s.width || '300') - 2;
    const winH = parseInt(s.height || '230') - 2;
    const caption = boxString(boxSingleLine(winData.attrs
        ? (winData.attrs['data-caption'] || '') : (winData.caption || '')));
    const bg = s.background ? rgbToHex(s.background) : 'FFFFFF';
    const formName = 'Form' + (isMain ? '' : ('' + i));
    const indent = isMain ? '\t' : '\t';

    let drawCode = '';
    let eventFuncs = '';
    let btnCalls = '';
    let keyCalls = '';
    let mouseCalls = '';
    let paintCalls = '';
    let startupCalls = '';
    let unsupported = '';
    let hasKey = false;
    let hasNativeKey = false;
    let hasNative = false;
    let nativeInit = '';
    let nativeDraw = '';
    let hasMouse = false;
    let btnId = 99;

    if (winData.attrs) {
        const winEvents = collectEvents(S.win, wName);
        for (const ev of winEvents) {
            const funcName = ev.name + '_' + ev.event;
            const args = argsToString(ev.event);
            eventFuncs += `void ${funcName}(${args})\n{\n${ev.code}\n}\n\n`;
            switch (ev.event) {
                case 'create':
                    startupCalls += `${indent}${funcName}();\n`;
                    break;
                case 'paint':
                    paintCalls += `${indent}${funcName}();\n`;
                    break;
                case 'keydown':
                case 'keypress':
                case 'keyup':
                    hasKey = true;
                    keyCalls += `${indent}${funcName}(_key_ascii, _key_scancode);\n`;
                    break;
                case 'mousemove':
                case 'mouseenter':
                case 'mouseleave':
                    hasMouse = true;
                    mouseCalls += `${indent}${funcName}(mouse.x, mouse.y);\n`;
                    break;
                case 'mousedown':
                case 'mouseup':
                    hasMouse = true;
                    mouseCalls += `${indent}${funcName}(mouse.x, mouse.y, mouse.lkm | (mouse.pkm << 1) | (mouse.mkm << 2));\n`;
                    break;
                case 'mousewheel':
                    hasMouse = true;
                    mouseCalls += `${indent}${funcName}(mouse.vert);\n`;
                    break;
                default:
                    unsupported += `\t// ${funcName}(): '${ev.event}' has no CMM mapping\n`;
            }
        }
    }

    const container = S.addwinelm;
    const children = container.children;

    for (let j = 0; j < children.length; j++) {
        const element = children[j];
        const componentDef = get_component_def(element);
        if (!hasRunnableComponent(componentDef)) {
            if (componentDef || element.hasAttribute('data-name')) {
                const type = componentDef?.name || 'Unknown component';
                omitted.add(type);
                unsupported += `\t// ${type}: not implemented; omitted from this build\n`;
            }
            continue;
        }

        const componentName = element.getAttribute('data-name');
        const isButton = componentDef.name === 'Button';
        if (isButton) btnId++;

        const events = collectEvents(element, componentName);
        if (componentDef.native) {
            hasNative = true;
            const native = boxWidget(element, componentDef, j, i, componentName,
                events.some(event => event.event === 'change'), box);
            nativeInit += native.init || '';
            nativeDraw += native.draw || '';
            if (native.mouse) {
                hasMouse = true;
                mouseCalls += '\tif (!ks_box_missing) {\n' + native.mouse.replace(/^\t/gm, '\t\t') + '\t}\n';
            }
            if (native.key) {
                hasKey = hasNativeKey = true;
                keyCalls += '\tif (!ks_box_missing) {\n' + native.key.replace(/^\t/gm, '\t\t') + '\t}\n';
            }
        } else {
            drawCode += generateDrawCode(element, componentName, btnId);
        }
        for (const ev of events) {
            const funcName = ev.name + '_' + ev.event;
            const args = argsToString(ev.event);
            eventFuncs += `void ${funcName}(${args})\n{\n${ev.code}\n}\n\n`;

            switch (ev.event) {
                case 'click':
                    btnCalls += `\t\t\tif (_click_id == ${btnId}) ${funcName}(mouse.x, mouse.y, _click_buttons);\n`;
                    break;
                case 'mousemove':
                case 'mouseenter':
                case 'mouseleave':
                    hasMouse = true;
                    mouseCalls += `${indent}${funcName}(mouse.x, mouse.y);\n`;
                    break;
                case 'mousedown':
                case 'mouseup':
                    hasMouse = true;
                    mouseCalls += `${indent}${funcName}(mouse.x, mouse.y, mouse.lkm | (mouse.pkm << 1) | (mouse.mkm << 2));\n`;
                    break;
                case 'mousewheel':
                    hasMouse = true;
                    mouseCalls += `${indent}${funcName}(mouse.vert);\n`;
                    break;
                case 'keydown':
                case 'keypress':
                case 'keyup':
                    hasKey = true;
                    keyCalls += `${indent}${funcName}(_key_ascii, _key_scancode);\n`;
                    break;
                case 'dblclick':
                    unsupported += `\t// ${funcName}(): dblclick not supported in CMM\n`;
                    break;
                case 'change':
                    if (componentDef.native) break;
                    unsupported += `\t// ${funcName}(): change not directly supported\n`;
                    break;
                case 'paint':
                    paintCalls += `${indent}${funcName}();\n`;
                    break;
                default:
                    unsupported += `\t// ${funcName}(): '${ev.event}' has no CMM mapping\n`;
            }
        }
    }

    let evMask = 'EVM_REDRAW + EVM_KEY + EVM_BUTTON';
    if (hasMouse) evMask += ' + EVM_MOUSE';
    if (hasNative) evMask += ' + EVM_MOUSE_FILTER';

    let code = '';
    code += `void draw_${wName}()\n{\n\tsc.get();\n`;
    code += drawCode;
    if (hasNative) {
        code += '\tif (ks_box_missing) {\n\t\tWriteText(8, 8, 0x80, 0x990000, "/sys/lib/box_lib.obj missing or incompatible");\n\t} else {\n';
        code += nativeDraw.replace(/^\t/gm, '\t\t') + '\t}\n';
    }
    code += '}\n\n';

    code += eventFuncs;

    if (unsupported) {
        code += '/* Unsupported:\n' + unsupported + '*/\n\n';
    }

    if (isMain) {
        code += 'void main()\n{\n';
        if (hasNative) code += '\tdword ks_box_before;\n';
        if (hasNativeKey) code += '\tdword _key_raw;\n';
        if (btnCalls) code += '\tdword _click_buttons;\n';
        code += '/* KSTUDIO_MAIN_STARTUP */\n';
        code += startupCalls;

        if (nativeInit) code += '\tif (!ks_box_missing) {\n' + nativeInit.replace(/^\t/gm, '\t\t') + '\t}\n';
        code += `\t@SetEventMask(${evMask});\n`;
        code += '\tloop() switch(WaitEvent())\n\t{\n';
        code += `\t\tcase evReDraw:\n`;
        code += `\t\t\tDefineAndDrawWindow(100, 50, ${winW}, ${winH}, 0x34, 0x${bg}, ${caption}, 0);\n`;
        code += `\t\t\tGetProcessInfo(#${formName}, SelfInfo);\n`;
        code += `\t\t\tdraw_${wName}();\n`;
        if (paintCalls) code += paintCalls.replace(/\t/g, '\t\t\t');
        code += `\t\t\tbreak;\n`;
        code += `\t\tcase evButton:\n`;
        code += `\t\t\t_click_id = GetButtonID();\n`;
        code += `\t\t\tif (_click_id == 1) @ExitProcess();\n`;
        if (btnCalls) code += `\t\t\tmouse.get();\n\t\t\t_click_buttons = mouse.lkm;\n\t\t\tif (mouse.pkm) _click_buttons |= 2;\n\t\t\tif (mouse.mkm) _click_buttons |= 4;\n`;
        code += btnCalls;
        code += `\t\t\tbreak;\n`;
        if (hasKey) {
            code += `\t\tcase evKey:\n`;
            if (hasNativeKey) code += '\t\t\t@GetKey();\n\t\t\t_key_raw = EAX;\n\t\t\t_key_ascii = _key_raw >> 8 & 255;\n\t\t\t_key_scancode = _key_raw >> 16 & 255;\n';
            else {
                code += `\t\t\t@GetKeyScancode();\n`;
                code += `\t\t\t_key_ascii = AL;\n`;
                code += `\t\t\t_key_scancode = AH;\n`;
            }
            code += keyCalls.replace(/\t/g, '\t\t\t');
            code += `\t\t\tbreak;\n`;
        }
        if (hasMouse) {
            code += `\t\tcase evMouse:\n`;
            code += `\t\t\tmouse.get();\n`;
            code += mouseCalls.replace(/\t/g, '\t\t\t');
            code += `\t\t\tbreak;\n`;
        }
        code += '\t}\n';
        code += '}\n';
    } else {
        code += `void thread_${wName}()\n{\n`;
        code += `\tdword _click_id, _key_ascii, _key_scancode;\n\n`;
        if (hasNative) code += '\tdword ks_box_before;\n';
        if (hasNativeKey) code += '\tdword _key_raw;\n';
        if (btnCalls) code += '\tdword _click_buttons;\n';
        if (startupCalls) code += startupCalls.replace(/\t/g, '\t') + '\n';
        if (nativeInit) code += '\tif (!ks_box_missing) {\n' + nativeInit.replace(/^\t/gm, '\t\t') + '\t}\n';
        code += `\t@SetEventMask(${evMask});\n`;
        code += `\tloop() switch(WaitEvent())\n\t{\n`;
        code += `\t\tcase evReDraw:\n`;
        code += `\t\t\tDefineAndDrawWindow(100, 50, ${winW}, ${winH}, 0x34, 0x${bg}, ${caption}, 0);\n`;
        code += `\t\t\tGetProcessInfo(#${formName}, SelfInfo);\n`;
        code += `\t\t\tdraw_${wName}();\n`;
        if (paintCalls) code += paintCalls.replace(/\t/g, '\t\t\t');
        code += `\t\t\tbreak;\n`;
        code += `\t\tcase evButton:\n`;
        code += `\t\t\t_click_id = GetButtonID();\n`;
        code += `\t\t\tif (_click_id == 1) @ExitProcess();\n`;
        if (btnCalls) code += `\t\t\tmouse.get();\n\t\t\t_click_buttons = mouse.lkm;\n\t\t\tif (mouse.pkm) _click_buttons |= 2;\n\t\t\tif (mouse.mkm) _click_buttons |= 4;\n`;
        code += btnCalls;
        code += `\t\t\tbreak;\n`;
        if (hasKey) {
            code += `\t\tcase evKey:\n`;
            if (hasNativeKey) code += '\t\t\t@GetKey();\n\t\t\t_key_raw = EAX;\n\t\t\t_key_ascii = _key_raw >> 8 & 255;\n\t\t\t_key_scancode = _key_raw >> 16 & 255;\n';
            else {
                code += `\t\t\t@GetKeyScancode();\n`;
                code += `\t\t\t_key_ascii = AL;\n`;
                code += `\t\t\t_key_scancode = AH;\n`;
            }
            code += keyCalls.replace(/\t/g, '\t\t\t');
            code += `\t\t\tbreak;\n`;
        }
        if (hasMouse) {
            code += `\t\tcase evMouse:\n`;
            code += `\t\t\tmouse.get();\n`;
            code += mouseCalls.replace(/\t/g, '\t\t\t');
            code += `\t\t\tbreak;\n`;
        }
        code += '\t}\n';
        code += '}\n\n';
    }

    return {code, formName};
}

function generateCode(omitted = new Set()) {
    save_window_state();

    let allForms = '';
    let threadCalls = '';
    let result = '';
    const box = {imports: new Set(), types: new Set(), focus: new Set(), data: []};

    const windowCount = S.count_stack;
    const savedIndex = S.current_win_index;
    const savedHtml = S.addwinelm.innerHTML;
    const savedData = S.window_data[savedIndex];

    for (let i = 0; i < windowCount; i++) {
        const data = S.window_data[i];
        if (!data) continue;
        applyWindowData(data);

        const isMain = (i === 0);
        const wName = win_name(data) || 'Window_' + (i + 1);
        const gen = generateWindowCode(i, data, isMain, box, omitted);

        if (!isMain) {
            allForms += `proc_info ${gen.formName};\n`;
            threadCalls += `\tdword _th_${wName} = @CreateThread(#thread_${wName}, 4096);\n`;
        }
        result += gen.code;
    }

    let header = `#define MEMSIZE 4096*10\n\n#include "gui.h"\n\nproc_info Form;\n`;
    if (allForms) header += allForms;
    header += boxHeader(box);

    result = result.replace('/* KSTUDIO_MAIN_STARTUP */\n', () =>
        (box.imports.size ? '\tks_box_load();\n' : '') + threadCalls);

    header += 'dword _click_id, _key_ascii, _key_scancode;\n\n';
    result = header + result;

    S.addwinelm.innerHTML = savedHtml;
    if (savedData) applyWindowData(savedData);

    return result;
}

// One successful executable per editor tab, never written to browser storage.
const CMM_KEX_MAX = 4 * 1024 * 1024;
let recentCmmBuild = null;

function isCmmBuffer(buffer) {
    return buffer instanceof ArrayBuffer && buffer.byteLength >= 36 && buffer.byteLength <= CMM_KEX_MAX;
}

function compile(mode) {
    const dialog = document.getElementById('emulator-dialog');
    const host = document.getElementById('emulator-host');
    if (document.documentElement.dataset.browserCompiler !== 'true' || dialog.open) return;
    const url = new URL(document.getElementById('open-full-emulator').href);
    if (url.origin !== location.origin) {
        set_text_stat_bar('C-- compiler must be on the same site.');
        return;
    }
    const omitted = new Set();
    const source = generateCode(omitted);
    if (!source || new TextEncoder().encode(source).length > 128 * 1024) {
        set_text_stat_bar('C-- source must be 1–128 KiB.');
        return;
    }
    const id = crypto.randomUUID();
    const run = mode === 1;
    const modalStatus = document.getElementById('emulator-build-status');
    const warning = document.getElementById('emulator-build-warning');
    warning.hidden = !omitted.size;
    warning.textContent = omitted.size ? 'Not included in this build: ' + [...omitted].join(', ') + '.' : '';
    const show = message => {
        modalStatus.hidden = !message;
        modalStatus.textContent = message;
        if (message) set_text_stat_bar(message);
    };
    url.searchParams.set('kstudio-build', 'cmm');
    const endpoint = url.href;
    const cached = recentCmmBuild?.source === source && recentCmmBuild.endpoint === endpoint
        ? recentCmmBuild : null;
    const frame = document.createElement('iframe');
    frame.title = 'KolibriOS Web Emulator';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.src = url.href;

    const clean = () => {
        clearTimeout(timer);
        removeEventListener('message', onResult);
        dialog.removeEventListener('close', clean);
    };
    const onResult = event => {
        if (event.source !== frame.contentWindow || event.origin !== 'null') return;
        const data = event.data;
        if (data?.id !== id) return;
        if (data.type === 'kstudio-cmm-progress' && data.phase === 'compiling') {
            show('Compiling C-- locally…');
            return;
        }
        if (data.type !== 'kstudio-cmm-result') return;
        clean();
        if (data.ok !== true) {
            show('C-- error: ' + String(data.error || 'Build failed').slice(0, 2048));
            return;
        }
        if (isCmmBuffer(data.buffer) && /^[0-9a-f]{64}$/.test(data.revision)) {
            recentCmmBuild = {source, endpoint, buffer: data.buffer, revision: data.revision};
        }
        if (run) {
            show('');
            set_text_stat_bar(data.reused === true ? 'Running unchanged app.kex.' : 'C-- build complete. Running app.kex.');
            return;
        }
        if (!isCmmBuffer(data.buffer)) {
            show('C-- returned an invalid file.');
            return;
        }
        const blobUrl = URL.createObjectURL(new Blob([data.buffer], { type: 'application/octet-stream' }));
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = 'app.kex';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
        set_text_stat_bar('C-- build complete: app.kex');
        dialog.close();
    };
    const timer = setTimeout(() => {
        clean();
        dialog.close();
        set_text_stat_bar('C-- build timed out.');
    }, 50000);
    addEventListener('message', onResult);
    dialog.addEventListener('close', clean, { once: true });
    frame.addEventListener('load', () => {
        const request = {type: 'kstudio-cmm-request', id, source, run};
        if (cached) {
            // Transfer a copy so a rejected revision or closed modal cannot detach the cached entry.
            const copy = cached.buffer.slice(0);
            request.reuse = {source: cached.source, revision: cached.revision, buffer: copy};
            frame.contentWindow.postMessage(request, '*', [copy]);
        } else frame.contentWindow.postMessage(request, '*');
    }, { once: true });
    show(cached ? 'Starting unchanged build…' : 'Compiling C-- locally…');
    host.replaceChildren(frame);
    dialog.showModal();
}

function showGeneratedCode() {
    const code = generateCode();
    document.getElementById('view-code-text').value = code;
    document.getElementById('code-viewer').style.display = 'flex';
}

function closeCodeViewer() {
    document.getElementById('code-viewer').style.display = 'none';
}

