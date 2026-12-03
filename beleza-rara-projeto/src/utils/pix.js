// Gera o "Pix copia e cola" (BR Code estático) conforme o padrão EMV do Banco Central.

const tlv = (id, valor) => id + String(valor.length).padStart(2, '0') + valor;

const limpar = texto =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '');

function crc16(texto) {
  let crc = 0xffff;

  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    }
    crc &= 0xffff;
  }

  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function gerarBrCode({ chave, nome, cidade, valor, txid }) {
  const conta = tlv('00', 'br.gov.bcb.pix') + tlv('01', chave);

  const payload =
    tlv('00', '01') +
    tlv('26', conta) +
    tlv('52', '0000') +
    tlv('53', '986') +
    tlv('54', valor.toFixed(2)) +
    tlv('58', 'BR') +
    tlv('59', limpar(nome).slice(0, 25)) +
    tlv('60', limpar(cidade).toUpperCase().slice(0, 15)) +
    tlv('62', tlv('05', txid)) +
    '6304';

  return payload + crc16(payload);
}

module.exports = { gerarBrCode, crc16 };
