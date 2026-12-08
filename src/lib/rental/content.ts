// 📄 src/lib/rental/content.ts
// Textos da página /locacao partilhados entre o servidor (JSON-LD FAQ) e o
// cliente. Baseados no e-mail do Maurício (2026-12-06) — não prometer nada
// que ele não tenha dito (ex.: multas por atraso, entrega ao domicílio).
import { company, getFormattedAddress } from '@/lib/config/company';
import { brl } from '@/lib/rental/pricing';

export function getRentalFaq(deposit: number) {
  return [
    {
      question: 'Preciso pagar alguma coisa agora?',
      answer:
        'Não. No site você faz o pedido de reserva. A nossa equipe entra em contato pelo WhatsApp para confirmar a disponibilidade e agendar o dia da retirada e o da devolução. O pagamento da locação é feito na retirada da capa.',
    },
    {
      question: 'Como funciona a caução?',
      answer: `Como no aluguel de um carro, na retirada são feitas duas operações no cartão: a cobrança da locação e uma caução de ${brl(deposit)} por capa, cancelada/estornada automaticamente na devolução. A caução só é usada se a capa não for devolvida no prazo combinado ou voltar danificada a ponto de não ser possível repará-la.`,
    },
    {
      question: 'O que o seguro cobre?',
      answer:
        'Está incluso na locação o seguro total contra avarias em alças, puxadores, zíperes, riscos e arranhões.',
    },
    {
      question: 'Posso alugar por mais de 20 dias?',
      answer:
        'Sim. Os períodos mais procurados são 10, 15 e 20 dias, mas você pode escolher mais dias. O valor é sempre a diária da capa multiplicada pelo número de dias.',
    },
    {
      question: 'Onde retiro e devolvo a capa?',
      answer: `No nosso endereço: ${company.name} · ${getFormattedAddress()}. O dia e o horário são combinados com a equipe depois do pedido.`,
    },
    {
      question: 'Quantas pranchas cabem?',
      answer:
        'Depende do modelo: cada capa indica o número de pranchas e o tamanho máximo. Na dúvida, fale com a gente no WhatsApp antes de reservar.',
    },
  ];
}
