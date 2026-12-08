# KStudio

Визуальный редактор приложений KolibriOS: формы, компоненты, события, генерация C-- и сборка в браузере.

[Открыть KStudio](https://paulcodeman.github.io/kolibrios-web-emulator/kstudio/)

- **Build** собирает текущий проект нативным C-- и скачивает `app.kex`.
- **Run** собирает проект и запускает его в общем эмуляторе KolibriOS.
- **Run .kex** открывает уже собранный файл.
- **Export / Import** сохраняют и открывают редактируемый проект `.kcm`.

Компиляция идёт во временной виртуальной файловой системе внутри браузера, без PHP, без доступа к диску компьютера и без отправки исходника на сервер. Нативный компилятор подгружается только при сборке.

Исходники редактора расположены в `index.htm`, `js/` и `style/`. Общий движок и публикация находятся в [kolibrios-web-emulator](https://github.com/paulcodeman/kolibrios-web-emulator). При открытии одного `index.htm` без издательской сборки редактор и генерация исходника доступны, а сборка отключена: для неё нужен комплект с эмулятором и компилятором.

[Исходники и лицензии инструментов сборки](https://paulcodeman.github.io/kolibrios-web-emulator/assets_kolibrios/kstudio-cmm-sources.md)

## Системные элементы KolibriOS

В палитре доступны кнопка, надпись, прямоугольник и пять реализованных элементов BoxLib. Кнопка подключает событие Click; надпись и прямоугольник служат для отображения. Заготовки скрыты только при добавлении новых компонентов; существующие проекты `.kcm` сохраняют их при открытии и экспорте. Сборка пропускает такие компоненты, а **Build** и **Run** перечисляют пропущенные типы.

**Edit Box**, **Check Box**, **Radio Group**, **Progress** и **ScrollBar** (горизонтальный или вертикальный) используют штатную библиотеку `/sys/lib/box_lib.obj`, а не веб-имитацию в программе. **Run** и **Run .kex** подключают временную копию уже встроенного системного диска; сам `.kex` библиотеку не дублирует. Для запуска вне KStudio библиотека должна быть на системном диске KolibriOS.

Холст использует размеры рабочей области окна без системной рамки и заголовка. При запуске рамка KolibriOS добавляется снаружи, поэтому элементы у нижнего края не обрезаются. Кнопка, надпись, фигура и элементы BoxLib отображаются в стиле стандартной темы встроенного эмулятора. Онлайн-редактор использует тот же растровый шрифт KolibriOS, что и эмулятор, включая кириллицу; сетка и выделение остаются подсказками редактора.

- У **Radio Group** варианты разделяются `|`, начальный номер начинается с 1.
- У **Progress** и **ScrollBar** начальное значение задаётся в процентах, от 0 до 100.
- Событие **Change** у поля ввода, флажка, группы и прокрутки срабатывает на реальное изменение. Например, для `Edit_1` текст доступен через `ks_Edit_1.text`, а для `RadioGroup_1` номер выбранного варианта через `ks_RadioGroup_1_choice`.
- Memo, TrackBar и WebBrowser пока не подключены к нативной библиотеке.

Первичные примеры ABI: [C-- BoxLib](https://github.com/KolibriOS/kolibrios/blob/f5fa7aae3063f80ddea413a828118c36403032bc/programs/cmm/lib/obj/box_lib.h), [CtrlDemo](https://github.com/KolibriOS/kolibrios/blob/f5fa7aae3063f80ddea413a828118c36403032bc/programs/develop/libraries/box_lib/asm/ctrldemo.asm), [реализация BoxLib](https://github.com/KolibriOS/kolibrios/tree/f5fa7aae3063f80ddea413a828118c36403032bc/programs/develop/libraries/box_lib).

Браузерный регрессионный тест (локально запущенная сборка Pages, Playwright и Chromium): `node tests/boxlib-browser.cjs http://127.0.0.1:8784/kstudio/`. История окон и экспорт: `node tests/window-history-browser.cjs http://127.0.0.1:8784/kstudio/`.

### Native KolibriOS skins

On the GitHub Pages build, **KolibriOS skin** changes the editor's window
frame, title bar and native button borders. **Run** and **Run .kex** start
the emulator with that exact skin from KolibriOS. This preview setting
does not change project coordinates or get embedded in the exported
project or executable. Explicit form/control colors and the existing
BoxLib color parameters stay intact. The editor grid and selection
handles are design aids and are not part of the application.
