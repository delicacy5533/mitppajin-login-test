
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
  
if ('serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
