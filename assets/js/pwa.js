(function () {
  'use strict';

  var script = document.currentScript;
  var base = script && script.src
    ? new URL('./', script.src)
    : new URL('./', window.location.href);

  var lang = document.documentElement.lang || 'zh';
  var core = window.CodeCalPwaCore || {
    getOfflineMessage: function (l) {
      return String(l).toLowerCase().indexOf('en') === 0
        ? 'Offline · Showing recently cached data'
        : '离线模式 · 正在显示最近缓存的数据';
    },
    getUpdateMessage: function (l) {
      return String(l).toLowerCase().indexOf('en') === 0
        ? 'A new version is available'
        : '发现新版本，刷新后生效';
    }
  };

  var offline = !navigator.onLine;
  var updateWorker = null;
  var dismissed = false;
  var reloading = false;
  var banner = null;
  var textNode = null;
  var actionBtn = null;

  function isEnglish() {
    return String(lang).toLowerCase().indexOf('en') === 0;
  }

  function ensureBanner() {
    if (banner || !document.body) return banner;
    banner = document.createElement('div');
    banner.id = 'codecal-pwa-status';
    banner.className = 'codecal-pwa-status';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    banner.hidden = true;

    textNode = document.createElement('span');
    textNode.className = 'codecal-pwa-text';

    actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'codecal-pwa-action';
    actionBtn.textContent = isEnglish() ? 'Reload' : '刷新更新';
    actionBtn.hidden = true;
    actionBtn.addEventListener('click', function () {
      if (updateWorker) updateWorker.postMessage({ type: 'SKIP_WAITING' });
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'codecal-pwa-close';
    closeBtn.setAttribute('aria-label', isEnglish() ? 'Dismiss' : '关闭提示');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', function () {
      dismissed = true;
      render();
    });

    banner.appendChild(textNode);
    banner.appendChild(actionBtn);
    banner.appendChild(closeBtn);
    document.body.appendChild(banner);
    return banner;
  }

  function render() {
    var el = ensureBanner();
    if (!el) return;
    if (dismissed) {
      el.hidden = true;
      return;
    }
    if (offline) {
      textNode.textContent = core.getOfflineMessage(lang);
      actionBtn.hidden = true;
      el.hidden = false;
    } else if (updateWorker) {
      textNode.textContent = core.getUpdateMessage(lang);
      actionBtn.hidden = false;
      el.hidden = false;
    } else {
      el.hidden = true;
    }
  }

  window.addEventListener('online', function () {
    offline = false;
    dismissed = false;
    render();
  });
  window.addEventListener('offline', function () {
    offline = true;
    dismissed = false;
    render();
  });
  render();

  function canRegister() {
    var host = window.location.hostname;
    return 'serviceWorker' in navigator && (
      window.location.protocol === 'https:' ||
      host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
    );
  }

  if (!canRegister()) return;

  var hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (hadController && !reloading) {
      reloading = true;
      window.location.reload();
    }
  });

  navigator.serviceWorker.register(new URL('sw.js', base).href, { scope: base.href })
    .then(function (registration) {
      if (registration.waiting && navigator.serviceWorker.controller) {
        updateWorker = registration.waiting;
        render();
      }
      registration.addEventListener('updatefound', function () {
        var worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', function () {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            updateWorker = worker;
            dismissed = false;
            render();
          }
        });
      });
    })
    .catch(function (error) {
      console.warn('[CodeCal] Service worker registration failed:', error);
    });
})();
