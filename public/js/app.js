let currentTicketId = 1;
const loadedTicketsCache = Object.fromEntries(TICKETS_DATA.map(t => [t.id,t.html]));
const TICKET_CONTENT_INDEX = Object.fromEntries(TICKETS_DATA.map(t => [
    t.id, t.html.replace(/<[^>]*>/g, ' ').toLowerCase()
]));
const fallback = new Map();
const prefs = {
    getItem(key) { try {return localStorage.getItem(key);} catch {return fallback.get(key);} },
    setItem(key,value) {
        try {localStorage.setItem(key,value);} catch {fallback.set(key,value);}
    }
};

// Application Bootstrap
document.addEventListener('DOMContentLoaded', () => {
    TICKETS_DATA.forEach(t => refreshBadge(t.id));
    window.addEventListener('resize', () => updateMobileTicketStrip(currentTicketId));
    document.documentElement.style.removeProperty('--ticket-font-scale');
    initTheme();
    initReadingProgress();
    initMobileTicketStrip();
    initMobileBottomBar();
    initBottomSheets();
    initGridSheetContent();
    initScrollTopButton();
    initSearch();
    initTicketSelection();
    initSidebarToggle();
    initSidebarResizer();
});

// ==============================================================================
// 1. Reading Progress Bar (Fixed Top)
// ==============================================================================
function initReadingProgress() {
    const progressBar = document.getElementById('readingProgress');
    if (!progressBar) return;

    window.addEventListener('scroll', () => {
        const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
        const progress = totalHeight > 0 ? (window.scrollY / totalHeight) * 100 : 0;
        progressBar.style.width = `${Math.min(100, Math.max(0, progress))}%`;
    }, { passive: true });
}

// ==============================================================================
// 2. Mobile Horizontal Ticket Strip (01..49 Quick Chips)
// ==============================================================================
function initMobileTicketStrip() {
    const strip = document.getElementById('mobileTicketStrip');
    if (!strip) return;

    strip.innerHTML = '';
    TICKETS_DATA.forEach(ticket => {
        const chip = document.createElement('button');
        chip.className = `strip-chip mod-${ticket.module}`;
        chip.setAttribute('data-ticket', ticket.id);
        chip.textContent = ticket.num;
        chip.title = `${ticket.num}. ${ticket.title}`;
        chip.addEventListener('click', () => {
            loadTicket(ticket.id);
        });
        strip.appendChild(chip);
    });
}

function updateMobileTicketStrip(ticketId) {
    const strip = document.getElementById('mobileTicketStrip');
    if (!strip) return;

    const chips = strip.querySelectorAll('.strip-chip');
    chips.forEach(chip => {
        const isActive = chip.getAttribute('data-ticket') === String(ticketId);
        chip.classList.toggle('active', isActive);
        if (isActive) {
            chip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
    });
}

// ==============================================================================
// 3. Mobile Bottom Navigation Bar
// ==============================================================================
function initMobileBottomBar() {
    const prevBtn = document.getElementById('mobilePrevBtn');
    const nextBtn = document.getElementById('mobileNextBtn');
    const tocBtn = document.getElementById('mobileTocBtn');
    const gridBtn = document.getElementById('mobileGridBtn');
    const matBtnBottom = document.getElementById('mobileMaterialsBtnBottom');
    const matBtnTop = document.getElementById('mobileMaterialsBtn');
    const searchBtnTop = document.getElementById('mobileSearchBtn');
    const navTitleBtn = document.getElementById('mobileNavTitle');

    if (prevBtn) {
        prevBtn.addEventListener('click', () => goToAdjacentTicket(-1));
    }
    if (nextBtn) {
        nextBtn.addEventListener('click', () => goToAdjacentTicket(1));
    }
    if (tocBtn) {
        tocBtn.addEventListener('click', () => openSheet('mobileTocSheet'));
    }
    if (gridBtn) {
        gridBtn.addEventListener('click', () => openSheet('mobileGridSheet'));
    }
    if (matBtnBottom) {
        matBtnBottom.addEventListener('click', () => openSheet('mobileMaterialsSheet'));
    }
    if (matBtnTop) {
        matBtnTop.addEventListener('click', () => openSheet('mobileMaterialsSheet'));
    }
    if (navTitleBtn) {
        navTitleBtn.addEventListener('click', () => openSheet('mobileGridSheet'));
    }
    if (searchBtnTop) {
        searchBtnTop.addEventListener('click', () => {
            openSheet('mobileGridSheet');
            setTimeout(() => {
                const searchInput = document.getElementById('mobileSheetSearchInput');
                if (searchInput) searchInput.focus();
            }, 300);
        });
    }
}

function goToAdjacentTicket(delta) {
    const nextId = currentTicketId + delta;
    if (nextId >= 1 && nextId <= TICKETS_DATA.length) {
        const dirText = delta > 0 ? `Билет ${String(nextId).padStart(2, '0')} →` : `← Билет ${String(nextId).padStart(2, '0')}`;
        showToast(dirText);
        loadTicket(nextId);
    } else if (nextId < 1) {
        showToast('Это первый билет (01)');
    } else {
        showToast('Это последний билет (49)');
    }
}

function updateBottomBarState(ticketId) {
    const prevBtn = document.getElementById('mobilePrevBtn');
    const nextBtn = document.getElementById('mobileNextBtn');
    const navNum = document.getElementById('mobileNavNum');
    const padded = String(ticketId).padStart(2, '0');

    if (navNum) navNum.textContent = padded;

    if (prevBtn) {
        const isFirst = ticketId <= 1;
        prevBtn.disabled = isFirst;
        prevBtn.classList.toggle('disabled', isFirst);
    }
    if (nextBtn) {
        const isLast = ticketId >= TICKETS_DATA.length;
        nextBtn.disabled = isLast;
        nextBtn.classList.toggle('disabled', isLast);
    }
}

// ==============================================================================
// 4. Bottom Sheets Architecture (Modal Drawers with Drag-to-Dismiss)
// ==============================================================================
function initBottomSheets() {
    const backdrop = document.getElementById('sheetBackdrop');
    const closeToc = document.getElementById('closeTocSheet');
    const closeGrid = document.getElementById('closeGridSheet');
    const closeMat = document.getElementById('closeMaterialsSheet');

    if (backdrop) {
        backdrop.addEventListener('click', closeAllSheets);
    }
    if (closeToc) closeToc.addEventListener('click', closeAllSheets);
    if (closeGrid) closeGrid.addEventListener('click', closeAllSheets);
    if (closeMat) closeMat.addEventListener('click', closeAllSheets);

    // Escape key closes sheets
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeAllSheets();
    });

    // Touch swipe down on handle bar to dismiss
    document.querySelectorAll('.mobile-sheet').forEach(sheet => {
        const handle = sheet.querySelector('.sheet-handle-bar');
        if (!handle) return;

        let startY = 0;
        let isDragging = false;

        handle.addEventListener('touchstart', (e) => {
            startY = e.touches[0].clientY;
            isDragging = true;
        }, { passive: true });

        handle.addEventListener('touchmove', (e) => {
            if (!isDragging) return;
            const currentY = e.touches[0].clientY;
            const deltaY = currentY - startY;
            if (deltaY > 0) {
                sheet.style.transform = `translateY(${deltaY}px)`;
            }
        }, { passive: true });

        handle.addEventListener('touchend', (e) => {
            if (!isDragging) return;
            isDragging = false;
            const endY = e.changedTouches[0].clientY;
            const deltaY = endY - startY;
            sheet.style.transform = '';
            if (deltaY > 60) {
                closeAllSheets();
            }
        }, { passive: true });
    });
}

function openSheet(sheetId) {
    closeAllSheets();
    const sheet = document.getElementById(sheetId);
    const backdrop = document.getElementById('sheetBackdrop');
    if (!sheet || !backdrop) return;

    backdrop.classList.add('active');
    sheet.classList.add('active');
    document.body.classList.add('sheet-open');
}

function closeAllSheets() {
    const backdrop = document.getElementById('sheetBackdrop');
    if (backdrop) backdrop.classList.remove('active');

    document.querySelectorAll('.mobile-sheet').forEach(sheet => {
        sheet.classList.remove('active');
        sheet.style.transform = '';
    });
    document.body.classList.remove('sheet-open');
}

// ==============================================================================
// 5. Dynamic TOC Generator for Current Ticket
// ==============================================================================
function generateTocContent(container, ticketId) {
    const tocBody = document.getElementById('sheetTocContent');
    const tocNum = document.getElementById('sheetTocNum');
    const tocTitle = document.getElementById('sheetTocTitle');
    const ticketInfo = TICKETS_DATA.find(t => t.id === Number(ticketId));

    if (tocNum) tocNum.textContent = ticketInfo ? ticketInfo.num : String(ticketId).padStart(2, '0');
    if (tocTitle && ticketInfo) tocTitle.textContent = ticketInfo.title;
    if (!tocBody) return;

    tocBody.innerHTML = '';

    // Collect all sections & headers
    const sections = container.querySelectorAll('section[id], div.vcard[id], [id^="sec-"]');
    if (sections.length === 0) {
        tocBody.innerHTML = '<div style="text-align: center; color: var(--text-muted); padding: 20px;">Разделы не найдены</div>';
        return;
    }

    sections.forEach((sec, idx) => {
        const secId = sec.getAttribute('id');
        if (!secId) return;

        // Determine title text and type
        const pill = sec.querySelector('.vcard-title-pill');
        let titleText = secId === 'sec-code' ? 'Код на Java++' :
            secId === 'sec-extra' ? 'Часть II. Дополнительно' : pill ? pill.textContent.trim() : (sec.querySelector('h1, h2, h3, h4')?.textContent.trim() || `Раздел ${idx + 1}`);

        // Classify category
        let itemClass = 'item-def';
        let tagText = 'Раздел';
        const lower = titleText.toLowerCase();

        if (lower.includes('определение') || lower.includes('[определение]')) {
            itemClass = 'item-def';
            tagText = 'Определение';
            titleText = titleText.replace(/\[определение\]/gi, '').trim();
        } else if (lower.includes('теорема') || lower.includes('лемма') || lower.includes('свойство')) {
            itemClass = 'item-thm';
            tagText = 'Теорема';
            titleText = titleText.replace(/\[теорема.*?\]/gi, '').trim();
        } else if (lower.includes('алгоритм') || lower.includes('метод')) {
            itemClass = 'item-alg';
            tagText = 'Алгоритм';
        } else if (lower.includes('код') || lower.includes('java')) {
            itemClass = 'item-code';
            tagText = 'Код';
        } else if (lower.includes('summary') || lower.includes('блиц') || lower.includes('резюме')) {
            itemClass = 'item-blitz';
            tagText = 'Summary';
        } else if (lower.includes('идея') || lower.includes('геометрия')) {
            itemClass = 'item-geo';
            tagText = 'Идея';
        }

        const btn = document.createElement('a');
        btn.className = `sheet-toc-item ${itemClass}`;
        btn.href = `#${secId}`;
        btn.innerHTML = `
            <span>${titleText}</span>
            <span class="sheet-toc-tag">${tagText}</span>
        `;

        btn.addEventListener('click', (e) => {
            e.preventDefault();
            closeAllSheets();
            const targetEl = document.getElementById(secId);
            if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                targetEl.classList.remove('highlight-pulse');
                void targetEl.offsetWidth; // Trigger reflow
                targetEl.classList.add('highlight-pulse');
            }
        });

        tocBody.appendChild(btn);
    });
}

// ==============================================================================
// 6. Grid & Search Bottom Sheet Content
// ==============================================================================
function initGridSheetContent() {
    const listBody = document.getElementById('mobileSheetListBody');
    const searchInput = document.getElementById('mobileSheetSearchInput');
    const clearBtn = document.getElementById('clearSheetSearch');
    if (!listBody) return;

    renderGridSheet();

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase().trim();
            if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';
            filterGridSheet(query);
        });
    }

    if (clearBtn && searchInput) {
        clearBtn.addEventListener('click', () => {
            searchInput.value = '';
            clearBtn.style.display = 'none';
            filterGridSheet('');
            searchInput.focus();
        });
    }
}

function renderGridSheet() {
    const listBody = document.getElementById('mobileSheetListBody');
    if (!listBody) return;

    listBody.innerHTML = '';

    // 1. Fast Number Grid (1..49)
    const gridWrap = document.createElement('div');
    gridWrap.className = 'sheet-grid-strip';
    gridWrap.id = 'sheetGridNumbers';

    TICKETS_DATA.forEach(ticket => {
        const chip = document.createElement('button');
        chip.className = `sheet-grid-chip mod-${ticket.module}`;
        chip.setAttribute('data-ticket', ticket.id);
        chip.textContent = ticket.num;
        chip.title = `${ticket.num}. ${ticket.title}`;
        chip.addEventListener('click', () => {
            closeAllSheets();
            loadTicket(ticket.id);
        });
        gridWrap.appendChild(chip);
    });
    listBody.appendChild(gridWrap);

    // 2. Grouped Module List
    let currentModule = 0;
    TICKETS_DATA.forEach(ticket => {
        if (ticket.module !== currentModule) {
            currentModule = ticket.module;
            const modHeader = document.createElement('div');
            modHeader.className = 'sheet-module-title';
            modHeader.textContent = ticket.moduleName;
            listBody.appendChild(modHeader);
        }

        const row = document.createElement('div');
        row.className = 'sheet-ticket-row';
        row.setAttribute('data-ticket', ticket.id);
        row.innerHTML = `
            <span class="sheet-ticket-num">${ticket.num}</span>
            <span class="sheet-ticket-name">${ticket.title}</span>
        `;
        row.addEventListener('click', () => {
            closeAllSheets();
            loadTicket(ticket.id);
        });
        listBody.appendChild(row);
    });
}

function filterGridSheet(query) {
    const rows = document.querySelectorAll('.sheet-ticket-row');
    const modHeaders = document.querySelectorAll('.sheet-module-title');
    const gridChips = document.querySelectorAll('.sheet-grid-chip');

    rows.forEach(row => {
        const id = row.getAttribute('data-ticket');
        const num = row.querySelector('.sheet-ticket-num')?.textContent.toLowerCase() || '';
        const name = row.querySelector('.sheet-ticket-name')?.textContent.toLowerCase() || '';
        const content = TICKET_CONTENT_INDEX[id] || '';

        const matches = matchesSearch(query,num,name,content);
        row.style.display = matches ? 'flex' : 'none';
    });

    // Filter grid chips too
    gridChips.forEach(chip => {
        const id = chip.getAttribute('data-ticket');
        const num = chip.textContent.toLowerCase();
        const content = TICKET_CONTENT_INDEX[id] || '';
        const ticket = TICKETS_DATA.find(t => t.id === Number(id));
        const name = ticket ? ticket.title.toLowerCase() : '';

        const matches = matchesSearch(query,num,name,content);
        chip.style.opacity = matches ? '1' : '0.25';
    });

    // Hide module headers if no visible rows
    modHeaders.forEach(header => {
        let sibling = header.nextElementSibling;
        let hasVisible = false;
        while (sibling && !sibling.classList.contains('sheet-module-title')) {
            if (sibling.classList.contains('sheet-ticket-row') && sibling.style.display !== 'none') {
                hasVisible = true;
                break;
            }
            sibling = sibling.nextElementSibling;
        }
        header.style.display = (!query || hasVisible) ? 'block' : 'none';
    });
}

function updateGridSheetActiveState(ticketId) {
    document.querySelectorAll('.sheet-grid-chip').forEach(chip => {
        chip.classList.toggle('active', chip.getAttribute('data-ticket') === String(ticketId));
    });
    document.querySelectorAll('.sheet-ticket-row').forEach(row => {
        row.classList.toggle('active', row.getAttribute('data-ticket') === String(ticketId));
    });
}

// ==============================================================================
// 7. Notification Toast System
// ==============================================================================
function showToast(message) {
    const toast = document.getElementById('swipeToast');
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.classList.remove('show');
    }, 1200);
}

// ==============================================================================
// 8. Floating Scroll-To-Top Button
// ==============================================================================
function initScrollTopButton() {
    const btn = document.getElementById('scrollTopBtn');
    if (!btn) return;

    window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
            btn.classList.add('visible');
        } else {
            btn.classList.remove('visible');
        }
    }, { passive: true });

    btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
}

// ==============================================================================
// 9. Code Snippets Copy Buttons
// ==============================================================================
function injectCodeCopyButtons(container) {
    const codeBlocks = container.querySelectorAll('pre');
    codeBlocks.forEach(pre => {
        if (pre.querySelector('.code-copy-btn')) return;

        const copyBtn = document.createElement('button');
        copyBtn.className = 'code-copy-btn';
        copyBtn.innerHTML = '📋 Копировать';
        copyBtn.setAttribute('aria-label', 'Скопировать код');

        copyBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const code = pre.querySelector('code')?.innerText || pre.innerText;
            try {
                await navigator.clipboard.writeText(code);
                copyBtn.innerHTML = '✓ Скопировано!';
                copyBtn.classList.add('copied');
                setTimeout(() => {
                    copyBtn.innerHTML = '📋 Копировать';
                    copyBtn.classList.remove('copied');
                }, 2000);
            } catch (err) {
                copyBtn.innerHTML = '✓ Скопировано';
            }
        });

        pre.appendChild(copyBtn);
    });
}

// ==============================================================================
// 10. Sidebar Toggle Logic (Desktop collapse + Mobile off-canvas drawer)
// ==============================================================================
function initSidebarToggle() {
    const toggleBtn = document.getElementById('sidebarToggle');
    const sidebar = document.querySelector('.app-sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (!toggleBtn || !sidebar) return;

    toggleBtn.addEventListener('click', () => {
        const icon = toggleBtn.querySelector('.btn-icon');
        if (window.innerWidth <= 860) {
            const isOpen = document.body.classList.toggle('sidebar-open');
            if (icon) icon.textContent = isOpen ? '✕' : '☰';
        } else {
            const isCollapsed = sidebar.classList.toggle('collapsed');
            document.body.classList.toggle('sidebar-collapsed', isCollapsed);
            if (icon) icon.textContent = isCollapsed ? '☰' : '✕';
        }
    });

    if (backdrop) {
        backdrop.addEventListener('click', () => {
            document.body.classList.remove('sidebar-open');
            const icon = toggleBtn.querySelector('.btn-icon');
            if (icon) icon.textContent = '☰';
        });
    }

    // Auto-close drawer on mobile when clicking a ticket item
    document.querySelectorAll('.ticket-item').forEach(item => {
        item.addEventListener('click', () => {
            if (window.innerWidth <= 860) {
                document.body.classList.remove('sidebar-open');
                const icon = toggleBtn.querySelector('.btn-icon');
                if (icon) icon.textContent = '☰';
            }
        });
    });
}

// ==============================================================================
// 11. Sidebar Resizer (Desktop drag-to-resize)
// ==============================================================================
function initSidebarResizer() {
    const resizer = document.getElementById('sidebarResizer');
    const sidebar = document.querySelector('.app-sidebar');
    if (!resizer || !sidebar) return;

    const savedWidth = prefs.getItem('algo_sidebar_width');
    if (savedWidth) {
        document.documentElement.style.setProperty('--sidebar-width', savedWidth + 'px');
    }

    let isResizing = false;

    resizer.addEventListener('mousedown', (e) => {
        isResizing = true;
        resizer.classList.add('is-resizing');
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        const newWidth = Math.max(260, Math.min(e.clientX, 650));
        document.documentElement.style.setProperty('--sidebar-width', newWidth + 'px');
    });

    document.addEventListener('mouseup', () => {
        if (isResizing) {
            isResizing = false;
            resizer.classList.remove('is-resizing');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            const widthVal = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'), 10);
            if (widthVal) {
                prefs.setItem('algo_sidebar_width', widthVal);
            }
        }
    });
}

// ==============================================================================
// 12. Search System (Sidebar Search + Highlight in Page)
// ==============================================================================
function initSearch() {
    const searchInput = document.getElementById('ticketSearch');
    if (!searchInput) return;

    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase().trim();
        const items = document.querySelectorAll('.ticket-item');

        items.forEach(item => {
            const ticketId = item.getAttribute('data-ticket');
            const num = item.querySelector('.ticket-num')?.textContent.toLowerCase() || '';
            const name = item.querySelector('.ticket-name')?.textContent.toLowerCase() || '';
            const content = TICKET_CONTENT_INDEX[ticketId] || '';

            const matches = matchesSearch(query,num,name,content);
            item.style.display = matches ? 'flex' : 'none';
        });

        document.querySelectorAll('.module-header').forEach(header => {
            let item = header.nextElementSibling;
            while (item?.classList.contains('ticket-item') && item.style.display === 'none')
                item = item.nextElementSibling;
            header.hidden = !item?.classList.contains('ticket-item');
        });
        highlightInPage(query);
    });
}

function highlightInPage(query) {
    const content = document.getElementById('ticketContainer');
    if (!content) return;

    const existingMarks = content.querySelectorAll('mark.search-highlight');
    existingMarks.forEach(mark => {
        const parent = mark.parentNode;
        parent.replaceChild(document.createTextNode(mark.textContent), mark);
        parent.normalize();
    });

    if (!query || query.length < 2) return;

    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            const tag = parent.tagName.toLowerCase();
            if (tag === 'script' || tag === 'style' || tag === 'pre' || tag === 'code' || parent.closest('.vcard-code') || parent.closest('mjx-container')) {
                return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
        }
    });

    const nodesToHighlight = [];
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.nodeValue.toLowerCase().includes(query)) {
            nodesToHighlight.push(node);
        }
    }

    nodesToHighlight.forEach(node => {
        const text = node.nodeValue;
        const regex = new RegExp(`(${escapeRegex(query)})`, 'gi');
        const frag = document.createDocumentFragment();
        let lastIdx = 0;
        let match;

        while ((match = regex.exec(text)) !== null) {
            if (match.index > lastIdx) {
                frag.appendChild(document.createTextNode(text.substring(lastIdx, match.index)));
            }
            const mark = document.createElement('mark');
            mark.className = 'search-highlight';
            mark.textContent = match[0];
            frag.appendChild(mark);
            lastIdx = regex.lastIndex;
        }

        if (lastIdx < text.length) {
            frag.appendChild(document.createTextNode(text.substring(lastIdx)));
        }

        node.parentNode.replaceChild(frag, node);
    });
}

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ==============================================================================
// 13. Dark / Light Theme Toggle
// ==============================================================================
function initTheme() {
    const themeBtn = document.getElementById('themeToggle');
    if (!themeBtn) return;

    const savedTheme = prefs.getItem('algo_theme') || 'light';
    applyTheme(savedTheme);

    themeBtn.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const newTheme = isDark ? 'light' : 'dark';
        applyTheme(newTheme);
    });
}

function applyTheme(theme) {
    const icon = document.getElementById('themeToggleIcon');
    const text = document.getElementById('themeToggleText');

    if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        prefs.setItem('algo_theme', 'dark');
        if (icon) icon.textContent = '☀️';
        if (text) text.textContent = 'Светлая';
    } else {
        document.documentElement.removeAttribute('data-theme');
        prefs.setItem('algo_theme', 'light');
        if (icon) icon.textContent = '🌙';
        if (text) text.textContent = 'Темная';
    }
}

// ==============================================================================
// 14. Dynamic Ticket Loader & Synchronizer
// ==============================================================================
function initTicketSelection() {
    const items = document.querySelectorAll('.ticket-item');
    items.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const ticketId = item.getAttribute('data-ticket');
            loadTicket(ticketId);
        });
    });

    // Check URL hash on page load
    const hash = window.location.hash;
    const match = hash.match(/ticket-(\d+)/);
    const initialTicket = match ? match[1] : '1';
    loadTicket(initialTicket);

    window.addEventListener('hashchange', () => {
        const h = window.location.hash;
        const m = h.match(/ticket-(\d+)/);
        loadTicket(m ? m[1] : 1);
    });
}

function loadTicket(ticketId) {
    ticketId = Number(ticketId);
    if (!Number.isInteger(ticketId) || !loadedTicketsCache[ticketId]) ticketId = 1;
    currentTicketId = Number(ticketId);


    // Update active states
    const items = document.querySelectorAll('.ticket-item');
    items.forEach(i => i.classList.toggle('active', i.getAttribute('data-ticket') === String(ticketId)));

    updateMobileTicketStrip(currentTicketId);
    updateBottomBarState(currentTicketId);
    updateGridSheetActiveState(currentTicketId);

    const container = document.getElementById('ticketContainer');
    const wip = document.getElementById('wip-placeholder');
    if (!container || !wip) return;

    if (window.MathJax?.typesetClear) MathJax.typesetClear([container,document.getElementById('sheetTocContent')]);
    wip.style.display = 'none';
    container.style.display = 'grid';
    container.innerHTML = loadedTicketsCache[ticketId];

    document.title = TICKETS_DATA[ticketId-1].title + ' · АиСД';
    container.querySelectorAll('a[href^="#sec-"]').forEach(link => {
        link.addEventListener('click', event => {
            event.preventDefault();
            const target = document.getElementById(link.hash.slice(1));
            requestAnimationFrame(() => target?.scrollIntoView({behavior:'smooth'}));
        });
    });
    const marks = document.createElement('div');
    marks.className = 'exam-line';
    marks.id = 'marks';
    container.querySelector('#sec-check').appendChild(marks);
    drawMarks(ticketId);
    // Prepare independently scrollable blocks (.vcard, tables, etc.)
    prepareScrollableBlocks(container);

    // Generate TOC content for mobile bottom sheet
    generateTocContent(container, currentTicketId);

    // Inject code copy buttons
    injectCodeCopyButtons(container);

    // Close mobile inline accordion on link click
    container.querySelectorAll('.mobile-toc-nav a').forEach(link => {
        link.addEventListener('click', () => {
            const acc = container.querySelector('.mobile-toc-accordion');
            if (acc) acc.removeAttribute('open');
        });
    });

    // Re-render MathJax equations
    if (window.MathJax?.typesetPromise) {
        window.MathJax.startup.promise.then(() => MathJax.typesetPromise([container,document.getElementById('sheetTocContent')])).then(() => {
            enableMouseDragScroll(container);
        }).catch(() => {});
    }

    const hash = '#ticket-' + ticketId;
    if (location.hash !== hash)
        history[location.hash ? 'pushState' : 'replaceState'](null, '', hash);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 14. Independent Horizontal Scroll Manager for Blocks on Mobile & Desktop
function prepareScrollableBlocks(container) {
    if (!container) return;

    // Wrap each .vcard inner content into .vcard-scroll-wrap if not already wrapped
    const vcards = container.querySelectorAll('.vcard');
    vcards.forEach(card => {
        if (!card.querySelector(':scope > .vcard-scroll-wrap')) {
            const wrap = document.createElement('div');
            wrap.className = 'vcard-scroll-wrap';
            while (card.firstChild) {
                wrap.appendChild(card.firstChild);
            }
            card.appendChild(wrap);
        }
    });

    // Ensure any table is in a scroll wrapper
    const tables = container.querySelectorAll('table');
    tables.forEach(table => {
        const parent = table.parentElement;
        if (!parent || (!parent.classList.contains('table-scroll-wrap') && !parent.getAttribute('style')?.includes('overflow-x'))) {
            const wrap = document.createElement('div');
            wrap.className = 'table-scroll-wrap';
            table.parentNode.insertBefore(wrap, table);
            wrap.appendChild(table);
        }
    });

    // Enable drag-to-scroll for mouse / desktop users
    enableMouseDragScroll(container);
}

function enableMouseDragScroll(container) {
    const scrollables = container.querySelectorAll('.vcard, .table-scroll-wrap, pre, mjx-container[jax="CHTML"][display="true"], [style*="overflow-x: auto"]');
    scrollables.forEach(el => {
        if (el.__dragScrollAttached) return;
        el.__dragScrollAttached = true;

        let isDown = false;
        let startX = 0;
        let scrollLeft = 0;
        let hasMoved = false;

        el.addEventListener('mousedown', (e) => {
            if (e.button !== 0 || e.target.closest('a, button, input, summary, details')) return;
            isDown = true;
            hasMoved = false;
            startX = e.pageX - el.offsetLeft;
            scrollLeft = el.scrollLeft;
        });

        window.addEventListener('mouseup', () => {
            if (isDown) {
                isDown = false;
                el.classList.remove('is-dragging');
            }
        });

        el.addEventListener('mousemove', (e) => {
            if (!isDown) return;
            const x = e.pageX - el.offsetLeft;
            const walk = (x - startX);
            if (Math.abs(walk) > 4) {
                hasMoved = true;
                el.classList.add('is-dragging');
                el.scrollLeft = scrollLeft - walk;
            }
        });

        el.addEventListener('click', (e) => {
            if (hasMoved) {
                e.preventDefault();
                e.stopPropagation();
            }
        }, true);
    });
}

function matchesSearch(query,num,name,content) {
    if (/^\d+$/.test(query)) return Number(num) === Number(query);
    return (name + ' ' + content).replaceAll('ё','е').includes(query.replaceAll('ё','е'));
}
const $ = selector => document.querySelector(selector);
const key = id => 'aads-exam-2026-' + id;
const statusOf = id => prefs.getItem(key(id));
function drawMarks(id) {
    $('#marks').innerHTML = ['done','review'].map((state,i) =>
        `<button class="btn-action" data-state="${state}" aria-pressed="${statusOf(id) === state}">${i ? '↻ Повторить' : '✓ Знаю'}</button>`
    ).join('');
    $('#marks').onclick = e => {
        const state = e.target.dataset.state;
        if (!state) return;
        prefs.setItem(key(id),statusOf(id) === state ? '' : state);
        drawMarks(id);
    };
    refreshBadge(id);
}
function refreshBadge(id) {
    const badge = document.querySelector(`.ticket-item[data-ticket="${id}"] .ticket-badge`);
    badge.textContent = ({done:'✓ Знаю',review:'↻ Повторить'})[statusOf(id)] || '';
}
