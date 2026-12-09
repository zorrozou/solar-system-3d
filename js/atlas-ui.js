// DOM controls for the observing desk. The simulation owns the native target
// selector, navigation, camera, time and layer state.
import { category, regions } from './navigation.js';
import { STATE } from './state.js';

const byId = id => document.getElementById(id);
const picker = byId('body-picker');
const catalog = byId('catalog-dialog');
const openCatalogButton = byId('catalog-open');
const search = byId('catalog-search');
const results = byId('catalog-results');
const clock = byId('time-adjust');
const infoButton = byId('body-info-toggle');
const infoPanel = byId('info-panel');
const groups = new Map(Object.entries(category));
const surfaceColors = {
    Sun: '#eab876', Mercury: '#afa69c', Venus: '#dbc695', Earth: '#7faed0', Moon: '#bcb9b0',
    Mars: '#c58566', Jupiter: '#d7ae8e', Saturn: '#d4bf8f', Uranus: '#9ebfbd', Neptune: '#8fb0c7',
    Pluto: '#bb9c88', Ceres: '#a7a8a6', Io: '#ddc56f', Europa: '#b8a795',
    Ganymede: '#a99c8d', Callisto: '#8d8881', Titan: '#d5a761',
};
let view = {};
let popup = null;
let selectedKind = '';

function setView(next) {
    if (view.body && next.body && view.body !== next.body && matchMedia('(max-width: 720px)').matches) {
        infoButton.setAttribute('aria-expanded', 'false');
    }
    view = next;
    byId('atlas-title').textContent = next.title;
    byId('atlas-english').textContent = next.english || '';
    byId('atlas-kind').textContent = next.category || groups.get(next.kind) || '观测区域';
    byId('observation-note').textContent = next.description || '';
    for (const control of document.querySelectorAll('[data-region]')) {
        control.setAttribute('aria-current', String(control.dataset.region === next.region && !next.body));
    }
    if (catalog.open) renderCatalog();
}
window.addEventListener('atlas:view', event => {
    if (event.detail?.title) setView(event.detail);
});

function closePopover(restoreFocus = false) {
    if (!popup) return;
    const { button, panel } = popup;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    popup = null;
    if (restoreFocus) button.focus();
}
for (const id of ['region-open','examples-open','layers-open']) {
    const button = byId(id);
    const panel = byId(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => {
        const alreadyOpen = popup?.button === button;
        closePopover();
        if (alreadyOpen) return;
        panel.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        popup = { button, panel };
    });
    panel.addEventListener('click', event => {
        if (event.target.closest('[data-region],[data-observation]')) closePopover(true);
    });
}
document.addEventListener('pointerdown', event => {
    if (popup && !popup.button.parentElement.contains(event.target)) {
        closePopover();
        if (event.target.tagName === 'CANVAS') event.stopPropagation();
    }
    if (clock.classList.contains('show') && !clock.contains(event.target) && !byId('adjust-btn').contains(event.target)) {
        clock.classList.remove('show');
        if (event.target.tagName === 'CANVAS') event.stopPropagation();
    }
}, true);
new MutationObserver(() => {
    byId('adjust-btn').setAttribute('aria-expanded', String(clock.classList.contains('show')));
}).observe(clock, { attributes:true, attributeFilter:['class'] });
byId('reset-btn').addEventListener('click', () => { clock.classList.remove('show'); byId('adjust-btn').focus(); });
byId('info-close').addEventListener('click', () => { infoButton.click(); infoButton.focus(); });

function renderCatalog() {
    const query = search.value.trim().toLocaleLowerCase();
    const grouped = new Map();
    const available = new Set();
    for (const option of picker.options) {
        if (!option.value) continue;
        const kind = option.dataset.kind;
        available.add(kind);
        if (selectedKind && selectedKind !== kind) continue;
        if (query && !(option.textContent+' '+option.value).toLocaleLowerCase().includes(query)) continue;
        if (!grouped.has(kind)) grouped.set(kind, []);
        grouped.get(kind).push(option);
    }
    updateFilters(available);
    const fragment = document.createDocumentFragment();
    for (const [kind, label] of groups) {
        const options = grouped.get(kind);
        if (!options) continue;
        const section = document.createElement('section');
        section.className = 'catalog-group';
        const heading = document.createElement('h3');
        heading.append(label);
        const count = document.createElement('span');
        count.textContent = options.length;
        heading.append(count);
        section.append(heading);
        for (const option of options) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'catalog-object';
            button.dataset.body = option.value;
            button.setAttribute('aria-current', String(option.value === picker.value));
            const dot = document.createElement('i');
            dot.className = 'catalog-dot';
            dot.setAttribute('aria-hidden','true');
            if (surfaceColors[option.value]) dot.style.setProperty('--body-color',surfaceColors[option.value]);
            const name = document.createElement('span');
            name.textContent = option.textContent;
            const english = document.createElement('small');
            english.lang = 'en';
            english.textContent = option.value;
            button.append(dot,name,english);
            section.append(button);
        }
        fragment.append(section);
    }
    if (!grouped.size) {
        const empty = document.createElement('p');
        empty.className = 'catalog-empty';
        empty.setAttribute('role','status');
        empty.textContent = query ? '没有找到匹配的天体。' : '正在读取天体目录…';
        fragment.append(empty);
    }
    results.replaceChildren(fragment);
}

function updateFilters(available) {
    const filters = byId('catalog-filters');
    const visible = ['', ...[...groups.keys()].filter(kind => available.has(kind))];
    // Reuse these controls so their keyboard focus survives selection and typing.
    if (filters.dataset.kinds !== visible.join(',')) {
        filters.replaceChildren();
        for (const kind of visible) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.filter = kind;
            button.textContent = groups.get(kind) || '全部';
            filters.append(button);
        }
        filters.dataset.kinds = visible.join(',');
    }
    for (const button of filters.children) {
        button.setAttribute('aria-pressed', String(button.dataset.filter === selectedKind));
    }
}
byId('catalog-filters').addEventListener('click', event => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    selectedKind = button.dataset.filter;
    renderCatalog();
    results.scrollTop = 0;
});

function openCatalog() {
    if (catalog.open) return;
    closePopover();
    search.value = '';
    selectedKind = '';
    renderCatalog();
    catalog.showModal();
    results.scrollTop = 0;
    if (matchMedia('(pointer:fine)').matches) search.focus();
    else byId('catalog-close').focus();
}
openCatalogButton.addEventListener('click', openCatalog);
byId('catalog-close').addEventListener('click', () => catalog.close());
catalog.addEventListener('close', () => openCatalogButton.focus());
catalog.addEventListener('click', event => {
    if (event.target === catalog) {
        const rect = catalog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX >= rect.right || event.clientY < rect.top || event.clientY >= rect.bottom) catalog.close();
    }
});
search.addEventListener('input', () => { renderCatalog(); results.scrollTop = 0; });
search.addEventListener('keydown', event => {
    const first = results.querySelector('button');
    if (!first) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); first.focus(); }
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); first.click(); }
});
results.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const options = [...results.querySelectorAll('button')];
    const current = options.indexOf(document.activeElement);
    if (current < 0) return;
    event.preventDefault();
    const next = current + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) search.focus();
    else options[Math.min(next, options.length - 1)].focus();
});
results.addEventListener('click', event => {
    const item = event.target.closest('button[data-body]');
    if (!item) return;
    picker.value = item.dataset.body;
    catalog.close();
    picker.dispatchEvent(new Event('change', { bubbles:true }));
});
new MutationObserver(() => { if (catalog.open) renderCatalog(); }).observe(picker,{childList:true,subtree:true});
if (typeof catalog.showModal === 'function') {
    openCatalogButton.hidden = false;
    picker.parentElement.classList.add('enhanced-picker');
    picker.tabIndex = -1;
    picker.setAttribute('aria-hidden','true');
}

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        if (catalog.open) catalog.close();
        else if (popup) closePopover(true);
        else if (clock.classList.contains('show')) { clock.classList.remove('show'); byId('adjust-btn').focus(); }
        else if (!infoPanel.hidden && infoButton.getAttribute('aria-expanded') === 'true') { infoButton.click(); infoButton.focus(); }
        else return;
        event.preventDefault();
        event.stopImmediatePropagation();
    } else if (event.key === '/' && !catalog.open && !openCatalogButton.hidden && !event.metaKey && !event.ctrlKey && !event.altKey &&
               !event.target.closest?.('input,select,textarea,[contenteditable=true]')) {
        event.preventDefault();
        openCatalog();
    }
}, true);

// Recover the active caption if a fast cached scene announces its view before
// this enhancement module has finished loading.
if (!view.title) {
    const option = picker.selectedOptions[0];
    if (option?.value) {
        setView({ title:option.text, english:option.value, kind:option.dataset.kind, body:option.value });
    } else if (STATE.ready && regions[STATE.region]) {
        setView({ ...regions[STATE.region], region: STATE.region, kind: 'region' });
    }
}
