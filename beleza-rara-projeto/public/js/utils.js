export const $ = (seletor, raiz = document) => raiz.querySelector(seletor);
export const $$ = (seletor, raiz = document) => [...raiz.querySelectorAll(seletor)];

export const brl = valor =>
  Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Escapa texto vindo do banco/usuário antes de colocá-lo em innerHTML.
export const esc = texto =>
  String(texto ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

export const soDigitos = texto => String(texto ?? '').replace(/\D/g, '');
export const arredondar = n => Math.round(n * 100) / 100;
