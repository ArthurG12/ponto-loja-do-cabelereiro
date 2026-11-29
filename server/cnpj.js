export function normalizeCnpj(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function calculateDigit(body) {
  const weights = body.length === 12
    ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = [...body].reduce((total, char, index) => {
    const value = char.charCodeAt(0) - 48;
    return total + value * weights[index];
  }, 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function isValidCnpj(value) {
  const cnpj = normalizeCnpj(value);
  if (!/^[A-Z0-9]{12}\\d{2}$/.test(cnpj)) return false;
  const first = calculateDigit(cnpj.slice(0, 12));
  const second = calculateDigit(cnpj.slice(0, 12) + first);
  return cnpj === cnpj.slice(0, 12) + String(first) + String(second);
}
