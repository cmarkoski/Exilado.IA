// Sessões do craft guiado no localStorage: o popup do item e a aba Ferramentas são janelas diferentes
// do mesmo app e enxergam o mesmo armazenamento.
import { CraftSessions } from './guided-craft';

const KEY = 'exiladoia.guided.sessions';

export function loadSessions(): CraftSessions {
  try {
    return CraftSessions.from(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return new CraftSessions();
  }
}

export function saveSessions(sessions: CraftSessions): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(sessions));
  } catch {
    /* sem armazenamento: o contador vale só enquanto o popup estiver aberto */
  }
}

export function clearSessions(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nada a limpar */
  }
}
