let _translator = null;

export function registerDataTranslator(fn) {
  _translator = fn;
}

export function tr(key, fallback, params = null) {
  if (typeof _translator === 'function') {
    return _translator(key, fallback, params);
  }
  let text = fallback ?? key;
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v ?? ''));
    }
  }
  return text;
}
