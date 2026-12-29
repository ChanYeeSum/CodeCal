(function () {
  'use strict';

  var tz = window.CodeCalTimezone;
  if (!tz) return;

  var lang = (document.documentElement.lang || 'zh-CN').toLowerCase().indexOf('en') === 0 ? 'en' : 'zh';
  var mode = tz.getMode(window.localStorage);
  var localZone = tz.localTimeZone();

  function format(value) {
    return tz.formatDisplay(value, mode, localZone);
  }

  function formatTime(value) {
    return tz.formatDisplayTime(value, mode, localZone);
  }

  function formatDate(value) {
    return tz.formatDisplayDate(value, mode, localZone);
  }

  function fullCalendarTimeZone() {
    return tz.resolveTimeZone(mode, localZone);
  }

  function label() {
    return tz.getDisplayLabel(mode, lang, localZone);
  }

  window.CodeCalTzUI = {
    mode: mode,
    lang: lang,
    localZone: localZone,
    format: format,
    formatTime: formatTime,
    formatDate: formatDate,
    label: label,
    fullCalendarTimeZone: fullCalendarTimeZone
  };

  function injectToggle() {
    var actions = document.querySelector('.header-actions');
    if (!actions) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'action-btn tz-toggle-btn';
    btn.title = lang === 'en' ? 'Switch display time zone' : '切换显示时区';
    btn.setAttribute('aria-label', btn.title);
    btn.textContent = lang === 'en'
      ? (mode === 'local' ? 'Local time' : 'Beijing time')
      : (mode === 'local' ? '本地时间' : '北京时间');
    btn.addEventListener('click', function () {
      var next = mode === 'local' ? 'beijing' : 'local';
      tz.setMode(window.localStorage, next);
      window.location.reload();
    });
    actions.insertBefore(btn, actions.firstChild);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectToggle);
  } else {
    injectToggle();
  }
})();
