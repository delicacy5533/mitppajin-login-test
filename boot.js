
    try {
      const v = JSON.parse(localStorage.getItem('mitppajin:UI_SIZE') || '{}');
      if (Number(v.app) > 0) document.documentElement.style.fontSize = (Number(v.app) * 100) + '%';
      // [v2.12] 👓 큰 글씨: 글자·색 + 두 손가락 확대
      if (v.big === true) {
        document.documentElement.classList.add('big');
        const vm = document.querySelector('meta[name="viewport"]');
        if (vm) vm.setAttribute('content', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
      }
    } catch (e) {}
  
{
  const ua = navigator.userAgent, root = document.documentElement, on = () => root.classList.contains('still');
  if (/Android/.test(ua) && /Chrome\//.test(ua) && matchMedia('(display-mode: browser)').matches) {
    const box = () => (on() && document.body) || root;
    const split = () => outerWidth > 0 && (outerWidth < screen.width * 0.85 || outerHeight < screen.height * 0.6);
    const fit = () => {
      const el = document.activeElement;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const want = /EdgA\//.test(ua) || split();
      if (want === on()) return;
      const y = box().scrollTop; root.classList.toggle('still', want); box().scrollTop = y;
    };
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => box().scrollTop });
    window.scrollTo = (...a) => box().scrollTo(...a);
    document.addEventListener('scroll', (e) => { if (e.target === document.body) window.dispatchEvent(new Event('scroll')); }, true);
    let later; addEventListener('resize', () => { fit(); clearTimeout(later); later = setTimeout(fit, 400); });
    document.addEventListener('focusout', () => { clearTimeout(later); later = setTimeout(fit, 400); });
    fit();
  }
}
if ('serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
