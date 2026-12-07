'use strict';

function validSymbol(raw) {
  const symbol = String(raw || '').trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9.\-:_]{0,23}$/.test(symbol) ? symbol : '';
}

module.exports = { validSymbol };
