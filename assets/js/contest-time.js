(function () {
  function parse(value) {
    if (value instanceof Date) {
      return new Date(value.getTime());
    }
    if (typeof value === 'string') {
      var trimmed = value.trim();
      if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
        return new Date(trimmed.replace(' ', 'T') + '+08:00');
      }
      var d = new Date(trimmed);
      if (!isNaN(d.getTime())) {
        return d;
      }
    }
    return null;
  }

  function getParts(value) {
    var d = parse(value);
    if (!d) return null;
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(d);
    var map = {};
    parts.forEach(function (p) {
      map[p.type] = Number(p.value);
    });
    return {
      year: map.year,
      month: map.month,
      day: map.day,
      hour: map.hour,
      minute: map.minute,
      second: map.second
    };
  }

  function formatDate(value) {
    var p = getParts(value);
    if (!p) return '';
    return p.year + '/' + String(p.month).padStart(2, '0') + '/' + String(p.day).padStart(2, '0');
  }

  function formatDateTime(value) {
    var p = getParts(value);
    if (!p) return '';
    return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0') + ' ' + String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0') + ':' + String(p.second).padStart(2, '0');
  }

  function formatTime(value) {
    var p = getParts(value);
    if (!p) return '';
    return String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0');
  }

  function getDateKey(value) {
    var p = getParts(value);
    if (!p) return '';
    return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0');
  }

  function toIso(value) {
    var p = getParts(value);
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
