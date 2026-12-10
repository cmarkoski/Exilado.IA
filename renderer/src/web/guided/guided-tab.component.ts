import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import { clearSessions, loadSessions } from './guided-store';

// Classes como aparecem em "Item Class:" do item copiado (o texto em português é traduzido para o inglês antes).
export const GUIDED_CLASSES = [
  'Body Armours', 'Helmets', 'Gloves', 'Boots', 'Shields', 'Bucklers', 'Foci', 'Quivers',
  'Amulets', 'Rings', 'Belts', 'Jewels',
  'Bows', 'Crossbows', 'Wands', 'Staves', 'Sceptres', 'Quarterstaves', 'Spears', 'Flails', 'Talismans',
  'One Hand Maces', 'Two Hand Maces', 'One Hand Swords', 'Two Hand Swords', 'One Hand Axes', 'Two Hand Axes', 'Daggers', 'Claws',
];

// Aba Ferramentas › Craft guiado: metas por tipo de peça e contador das sessões.
@Component({
  selector: 'app-guided-tab',
  imports: [FormsModule, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guided-tab.component.html',
  styleUrl: './guided-tab.component.scss',
})
export class GuidedTabComponent {
  protected readonly cfg = inject(ConfigService);
  protected readonly classes = GUIDED_CLASSES;
  protected readonly itemClass = signal(GUIDED_CLASSES[0]);
  protected readonly guided = computed(() => this.cfg.config().guided ?? { enabled: true, limit: 0, goals: {} });
  protected readonly goals = computed(() => this.guided().goals?.[this.itemClass()] ?? '');
  protected readonly session = signal(loadSessions());
  protected readonly filled = computed(() => new Set(Object.entries(this.guided().goals ?? {}).filter(([, v]) => v.trim()).map(([k]) => k)));

  protected setEnabled(on: boolean): void {
    this.cfg.patch('guided', { enabled: on });
  }

  protected setLimit(value: number | string): void {
    const n = Math.max(0, Math.min(999, Math.round(Number(value) || 0)));
    this.cfg.patch('guided', { limit: n });
  }

  protected setGoals(text: string): void {
    this.cfg.patch('guided', { goals: { ...(this.guided().goals ?? {}), [this.itemClass()]: text } });
  }

  protected reset(): void {
    clearSessions();
    this.session.set(loadSessions());
  }

  protected refresh(): void {
    this.session.set(loadSessions());
  }
}
