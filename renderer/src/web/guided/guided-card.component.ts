import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { I18n, TPipe } from '../i18n/i18n';
import { ItemInfoState } from '../item-check/item-info.state';
import { advise, goalStatus, goalsFor, type GoalStatus, type GuidedAdvice } from './guided-craft';
import { loadSessions, saveSessions } from './guided-store';

const CRAFTABLE = new Set(['Normal', 'Magic', 'Rare']);

// Bloco do craft guiado dentro do popup do item (Ctrl+C no jogo).
@Component({
  selector: 'app-guided-card',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guided-card.component.html',
  styleUrl: './guided-card.component.scss',
})
export class GuidedCardComponent {
  private readonly cfg = inject(ConfigService);
  private readonly i18n = inject(I18n);
  private readonly state = inject(ItemInfoState);

  protected readonly view = signal<{ advice: GuidedAdvice; goals: GoalStatus[]; attempts: number; resumed: boolean } | null>(null);
  protected readonly text = computed(() => {
    const v = this.view();
    if (!v) return '';
    const note = v.advice.note ? ' ' + this.i18n.t(v.advice.note.key, v.advice.note.params) : '';
    return this.i18n.t(v.advice.key, v.advice.params) + note;
  });

  constructor() {
    effect(() => {
      const item = this.state.item();
      const guided = this.cfg.config().guided;
      untracked(() => {
        if (!item || !guided?.enabled || !CRAFTABLE.has(item.rarity)) {
          this.view.set(null);
          return;
        }
        const goals = goalsFor(guided.goals ?? {}, item.itemClass);
        const sessions = loadSessions();
        const session = sessions.update(item);
        saveSessions(sessions);
        this.view.set({
          advice: advise(item, goals, session.attempts, guided.limit ?? 0),
          goals: goalStatus(item, goals),
          attempts: session.attempts,
          resumed: sessions.resumed,
        });
      });
    });
  }
}
