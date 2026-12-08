// 📄 src/lib/rental/defaults.ts
// Modelo inicial sugerido no admin (botão "Criar modelo do e-mail do
// Maurício"), com o texto e os valores enviados por ele em 2026-12-06.

export const DEFAULT_RENTAL_ITEM = {
  name: "Capa Sarcófago Tripla 6'6",
  shortDescription:
    "Para até 3 pranchas de até 6'6, com alça de mão e de ombro.",
  description:
    "Capa Sarcófago Tripla 6'6 para até 03 (três) pranchas de surf tamanho 6'6 pés, sem rodinha, feita em nylon, com alça de mão e alça de ombro, zíper com duplo cursor e duas proteções internas para colocar entre as pranchas.\n\nImagem do produto meramente ilustrativa — sujeito a disponibilidade no estoque.",
  boardCapacity: 3,
  maxBoardSize: "6'6",
  hasWheels: false,
  features: [
    'Nylon resistente',
    'Alça de mão e alça de ombro',
    'Zíper com duplo cursor',
    '2 proteções internas entre as pranchas',
  ],
  dailyRate: 18,
  minDays: 10,
  deposit: 2500,
  maxInstallments: 4,
  quantity: 1,
  isActive: true,
  sortOrder: 0,
};
