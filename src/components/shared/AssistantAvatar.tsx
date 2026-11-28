// 📄 src/components/shared/AssistantAvatar.tsx
// Ícone da assistente virtual (SVG inline, sem pedido de rede).
// Abstrato de propósito: headset + brilho de IA, sem personagem, para deixar
// claro que o atendimento é automático. O fundo verde-água ocupa o quadrado
// todo, por isso cobre o círculo do contentor (bg-brand-100) por completo.

import { useId } from 'react';

export default function AssistantAvatar({
  className,
}: {
  className?: string;
}) {
  // id único por instância: o avatar aparece várias vezes na mesma página
  const gradientId = `assistant-bg-${useId().replace(/:/g, '')}`;

  return (
    <svg
      viewBox='0 0 512 512'
      className={className}
      aria-hidden='true'
      focusable='false'
    >
      <defs>
        <linearGradient id={gradientId} x1='0' y1='0' x2='1' y2='1'>
          <stop offset='0' stopColor='#2DD4BF' />
          <stop offset='1' stopColor='#0F766E' />
        </linearGradient>
      </defs>

      {/* Fundo */}
      <rect width='512' height='512' fill={`url(#${gradientId})`} />

      {/* Headset: arco e haste do microfone */}
      <g fill='none' stroke='#FFFFFF' strokeWidth='24' strokeLinecap='round'>
        <path d='M150 284 A106 106 0 0 1 362 284' />
        <path d='M362 344 Q362 394 304 394' />
      </g>

      {/* Auscultadores e microfone */}
      <rect x='126' y='262' width='48' height='90' rx='22' fill='#FFFFFF' />
      <rect x='338' y='262' width='48' height='90' rx='22' fill='#FFFFFF' />
      <circle cx='290' cy='394' r='16' fill='#FFFFFF' />

      {/* Brilho de IA */}
      <path
        d='M256 250 C262 282 274 294 306 300 C274 306 262 318 256 350 C250 318 238 306 206 300 C238 294 250 282 256 250 Z'
        fill='#FFFFFF'
      />
      <path
        d='M308 222 C311 236 316 241 330 244 C316 247 311 252 308 266 C305 252 300 247 286 244 C300 241 305 236 308 222 Z'
        fill='#FFFFFF'
        opacity='0.85'
      />
    </svg>
  );
}
