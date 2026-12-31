(function () {
  var tz = window.CodeCalTimezone;
  if (!tz) return;

  function parse(value) {
    return tz.parseStart(value);
  }

  function getParts(value) {
    return tz.getParts(value, tz.BEIJING_ZONE);
  }

  function formatDate(value) {
    var p = tz.getParts(value, tz.BEIJING_ZONE);
    if (!p) return '';
    return p.year + '/' + String(p.month).padStart(2, '0') + '/' + String(p.day).padStart(2, '0');
  }

  function formatDateTime(value) {
    var p = tz.getParts(value, tz.BEIJING_ZONE);
    if (!p) return '';
    return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0') + ' ' + String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0') + ':' + String(p.second).padStart(2, '0');
  }

  function formatTime(value) {
    var p = tz.getParts(value, tz.BEIJING_ZONE);
    if (!p) return '';
    return String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0');
  }

  function getDateKey(value) {
    var p = tz.getParts(value, tz.BEIJING_ZONE);
    if (!p) return '';
    return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0');
  }

  function toIso(value) {
    var p = tz.getParts(value, tz.BEIJING_ZONE);
    if (!p) return null;
    return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0') + 'T' + String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0') + ':' + String(p.second).padStart(2, '0') + '+08:00';
  }

  window.CodeCalTime = {
    parse: parse,
    getParts: getParts,
    formatDate: formatDate,
    formatDateTime: formatDateTime,
    formatTime: formatTime,
    getDateKey: getDateKey,
    toIso: toIso
  };
})();
