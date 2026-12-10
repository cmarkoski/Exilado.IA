import { ChangeDetectionStrategy, Component } from '@angular/core';

// Exilado.IA: escudo com martelo de craft (mesmo desenho de build/icone.svg), no lugar do estandarte original.
@Component({
  selector: 'app-emblem',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ':host{display:block} svg{width:100%;height:100%;overflow:visible}',
  template: `
  <svg viewBox="0 0 80 160" aria-hidden="true">
    <defs>
      <radialGradient id="eia-shield" cx=".5" cy=".4" r=".7">
        <stop offset="0" stop-color="#23415f" />
        <stop offset="1" stop-color="#0f1d2c" />
      </radialGradient>
      <linearGradient id="eia-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f6d58b" />
        <stop offset="0.5" stop-color="#c9963f" />
        <stop offset="1" stop-color="#7d5622" />
      </linearGradient>
    </defs>
    <circle cx="40" cy="80" r="35" fill="url(#eia-shield)" stroke="url(#eia-gold)" stroke-width="3.5" />
    <circle cx="40" cy="80" r="29" fill="none" stroke="#c9963f" stroke-width="0.8" stroke-dasharray="1.5 3.5" opacity=".7" />
    <g transform="translate(3 1) rotate(-35 40 80)">
      <rect x="37.6" y="62" width="4.8" height="40" rx="1.6" fill="#8a5a2b" stroke="#3b250f" stroke-width="0.6" />
      <rect x="24" y="55" width="32" height="14" rx="2.4" fill="url(#eia-gold)" stroke="#5a3d15" stroke-width="0.8" />
      <path d="M26.4 57.8 h27.2" stroke="#fff3cf" stroke-width="0.8" opacity=".55" />
    </g>
    <path d="M60 52 l1.8 5.2 l5.2 1.8 l-5.2 1.8 l-1.8 5.2 l-1.8 -5.2 l-5.2 -1.8 l5.2 -1.8 z" fill="#9fd8ff" />
  </svg>`,
})
export class EmblemComponent {}
