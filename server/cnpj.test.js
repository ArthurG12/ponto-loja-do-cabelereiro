import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidCnpj, normalizeCnpj } from './cnpj.js';

test('normalizes and validates the official alphanumeric CNPJ example', () => {
  assert.equal(normalizeCnpj('12.abc.345/01de-35'), '12ABC34501DE35');
  assert.equal(isValidCnpj('12.ABC.345/01DE-35'), true);
});

test('continues accepting valid legacy numeric CNPJ', () => {
  assert.equal(isValidCnpj('12.345.678/0001-95'), true);
});

test('rejects invalid characters, length and check digits', () => {
  assert.equal(isValidCnpj('12ABC34501DE36'), false);
  assert.equal(isValidCnpj('12ABC34501DE3X'), false);
  assert.equal(isValidCnpj('12ABC34501DE'), false);
});
