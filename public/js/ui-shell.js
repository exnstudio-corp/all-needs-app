/* Shared shell behavior for both the storefront and dashboard:
   - light/dark theme toggle (persisted)
   - collapsible sidebar nav on desktop (persisted)
   - floating "scroll to bottom" / "back to top" buttons (show while
     scrolling, auto-hide after 3s idle)
   - mouse-wheel support for horizontally-scrolling strips (nav, tables) */
(function () {
  const THEME_KEY = 'an_theme_v2';
  const NAV_KEY = 'an_nav_collapsed';

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
  }

  function initTheme() {
    applyTheme(localStorage.getItem(THEME_KEY) || 'light');

    const btn = document.getElementById('themeToggle');
    if (!btn) return;

    btn.addEventListener('click', () => {
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      const next = isLight ? 'dark' : 'light';
      applyTheme(next);
      localStorage.setItem(THEME_KEY, next);
    });
  }

  function initNavCollapse() {
    const nav = document.querySelector('nav.topnav');
    const btn = document.getElementById('navCollapseBtn');
    if (!nav || !btn) return;

    if (localStorage.getItem(NAV_KEY) === '1') {
      nav.classList.add('is-collapsed');
    }

    btn.addEventListener('click', () => {
      const collapsed = nav.classList.toggle('is-collapsed');
      localStorage.setItem(NAV_KEY, collapsed ? '1' : '0');
    });
  }

  function initScrollButtons() {
    const bottomBtn = document.getElementById('scrollBottomBtn');
    const topBtn = document.getElementById('scrollTopBtn');
    if (!bottomBtn && !topBtn) return;

    const TOP_VISIBLE_AFTER = 300; // px scrolled before "Back to top" makes sense
    let hideTimer = null;

    function handleScroll() {
      const scrollable = document.documentElement.scrollHeight > window.innerHeight + 200;
      const scrolledDown = window.scrollY > TOP_VISIBLE_AFTER;

      if (bottomBtn) bottomBtn.hidden = !scrollable;
      if (topBtn) topBtn.hidden = !scrolledDown;

      clearTimeout(hideTimer);
      if (scrollable || scrolledDown) {
        hideTimer = setTimeout(() => {
          if (bottomBtn) bottomBtn.hidden = true;
          if (topBtn) topBtn.hidden = true;
        }, 3000);
      }
    }

    window.addEventListener('scroll', handleScroll, { passive: true });

    if (bottomBtn) {
      bottomBtn.addEventListener('click', () => {
        const footer = document.querySelector('.site-footer');
        if (footer) {
          footer.scrollIntoView({ behavior: 'smooth', block: 'end' });
        } else {
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
        }
      });
    }

    if (topBtn) {
      topBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  // Lets a plain vertical mouse wheel scroll horizontal strips (the mobile
  // nav row, data tables, the detail-modal thumbnail strip) without
  // requiring Shift — only kicks in when the element actually overflows
  // horizontally, and steps aside for trackpad gestures that are already
  // moving horizontally on their own.
  function enableWheelHorizontalScroll(selectors) {
    const elements = document.querySelectorAll(selectors.join(','));
    elements.forEach(el => {
      el.addEventListener('wheel', (e) => {
        if (el.scrollWidth <= el.clientWidth) return;
        if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }, { passive: false });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initNavCollapse();
    initScrollButtons();
    enableWheelHorizontalScroll(['.topnav-inner', '.manage-table-wrap', '.detail-thumbs']);
  });
})();
