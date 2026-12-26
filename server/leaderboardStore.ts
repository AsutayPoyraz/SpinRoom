import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_ELO,
  applyEloMatch,
  getCurrentWeekKey,
  getLeagueForElo,
  type LeaderboardEntry,
} from '../src/game/elo.ts';

export interface LeaderboardRecord {
  playerId: string;
  name: string;
  elo: number;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  weekKey: string;
  updatedAt: number;
}

export interface LeaderboardStore {
  readonly backend: 'local' | 'supabase';
  getPlayer(playerId: string): Promise<LeaderboardEntry | null>;
  getTop(options?: { scope?: 'weekly' | 'all'; weekKey?: string; limit?: number }): Promise<LeaderboardEntry[]>;
  recordRankedResult(input: {
    winnerId: string;
    winnerName: string;
    loserId: string;
    loserName: string;
    weekKey?: string;
    now?: number;
  }): Promise<{
    winner: LeaderboardEntry;
    loser: LeaderboardEntry;
    deltaWin: number;
    deltaLoss: number;
  }>;
}

function sanitizeName(raw: string): string {
  const clean = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 24);
  return clean.length > 0 ? clean : 'Oyuncu';
}

function sanitizeId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return clean;
}

function toEntry(rec: LeaderboardRecord): LeaderboardEntry {
  return {
    ...rec,
    league: getLeagueForElo(rec.elo),
  };
}

function makeDefaultRecord(playerId: string, name: string, weekKey: string, now: number): LeaderboardRecord {
  return {
    playerId,
    name: sanitizeName(name),
    elo: DEFAULT_ELO,
    wins: 0,
    losses: 0,
    streak: 0,
    bestStreak: 0,
    weekKey,
    updatedAt: now,
  };
}

export class LocalLeaderboardStore implements LeaderboardStore {
  public readonly backend = 'local' as const;
  private records = new Map<string, LeaderboardRecord>();
  private readonly filePath: string | null;

  constructor(filePath?: string | null) {
    this.filePath = filePath === undefined
      ? path.resolve(process.cwd(), '.data', 'leaderboard.json')
      : filePath;
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.filePath) return;
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (!Array.isArray(raw)) return;
      for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const id = sanitizeId(String(item.playerId ?? ''));
        if (!id) continue;
        const elo = Number(item.elo);
        this.records.set(id, {
          playerId: id,
          name: sanitizeName(String(item.name ?? 'Oyuncu')),
          elo: Number.isFinite(elo) ? Math.max(100, Math.round(elo)) : DEFAULT_ELO,
          wins: Math.max(0, Math.floor(Number(item.wins) || 0)),
          losses: Math.max(0, Math.floor(Number(item.losses) || 0)),
          streak: Math.max(0, Math.floor(Number(item.streak) || 0)),
          bestStreak: Math.max(0, Math.floor(Number(item.bestStreak) || 0)),
          weekKey: typeof item.weekKey === 'string' && item.weekKey ? item.weekKey : getCurrentWeekKey(),
          updatedAt: Number.isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : Date.now(),
        });
      }
    } catch {
      // Bozuk veya okunamayan yerel dosyada bellek ile devam et
    }
  }

  private saveToDisk(): void {
    if (!this.filePath) return;
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const data = JSON.stringify([...this.records.values()], null, 2);
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, data, 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Salt okunur ortamda yalnızca bellek içi çalışmaya devam et
    }
  }

  public async getPlayer(playerId: string): Promise<LeaderboardEntry | null> {
    const id = sanitizeId(playerId);
    const rec = this.records.get(id);
    return rec ? toEntry(rec) : null;
  }

  public async getTop(
    options: { scope?: 'weekly' | 'all'; weekKey?: string; limit?: number } = {},
  ): Promise<LeaderboardEntry[]> {
    const scope = options.scope === 'all' ? 'all' : 'weekly';
    const weekKey = options.weekKey ?? getCurrentWeekKey();
    const limit = Math.max(1, Math.min(100, Math.floor(options.limit ?? 25)));

    const list = [...this.records.values()]
      .filter((r) => scope === 'all' || r.weekKey === weekKey)
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins || a.updatedAt - b.updatedAt)
      .slice(0, limit);

    return list.map(toEntry);
  }

  public async recordRankedResult(input: {
    winnerId: string;
    winnerName: string;
    loserId: string;
    loserName: string;
    weekKey?: string;
    now?: number;
  }): Promise<{
    winner: LeaderboardEntry;
    loser: LeaderboardEntry;
    deltaWin: number;
    deltaLoss: number;
  }> {
    const now = input.now ?? Date.now();
    const weekKey = input.weekKey ?? getCurrentWeekKey(new Date(now));
    const wId = sanitizeId(input.winnerId);
    const lId = sanitizeId(input.loserId);

    const wCur = this.records.get(wId) ?? makeDefaultRecord(wId, input.winnerName, weekKey, now);
    const lCur = this.records.get(lId) ?? makeDefaultRecord(lId, input.loserName, weekKey, now);

    const res = applyEloMatch(
      wCur.elo,
      lCur.elo,
      'A',
      wCur.wins + wCur.losses,
      lCur.wins + lCur.losses,
    );

    const nextWinner: LeaderboardRecord = {
      playerId: wId,
      name: sanitizeName(input.winnerName),
      elo: res.nextA,
      wins: wCur.wins + 1,
      losses: wCur.losses,
      streak: wCur.streak + 1,
      bestStreak: Math.max(wCur.bestStreak, wCur.streak + 1),
      weekKey,
      updatedAt: now,
    };
    const nextLoser: LeaderboardRecord = {
      playerId: lId,
      name: sanitizeName(input.loserName),
      elo: res.nextB,
      wins: lCur.wins,
      losses: lCur.losses + 1,
      streak: 0,
      bestStreak: lCur.bestStreak,
      weekKey,
      updatedAt: now,
    };

    this.records.set(wId, nextWinner);
    this.records.set(lId, nextLoser);
    this.saveToDisk();

    return {
      winner: toEntry(nextWinner),
      loser: toEntry(nextLoser),
      deltaWin: res.deltaA,
      deltaLoss: res.deltaB,
    };
  }
}

class SupabaseLeaderboardStore implements LeaderboardStore {
  public readonly backend = 'supabase' as const;
  private readonly baseUrl: string;
  private readonly serviceKey: string;
  private readonly fallback: LocalLeaderboardStore;

  constructor(baseUrl: string, serviceKey: string, fallback: LocalLeaderboardStore) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.serviceKey = serviceKey;
    this.fallback = fallback;
  }

  private headers(): Record<string, string> {
    return {
      apikey: this.serviceKey,
      Authorization: `Bearer ${this.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    };
  }

  private async request<T>(endpoint: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}/rest/v1/${endpoint}`, {
      ...init,
      headers: { ...this.headers(), ...(init?.headers as Record<string, string> | undefined) },
    });
    if (!res.ok) {
      throw new Error(`Leaderboard store HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  }

  public async getPlayer(playerId: string): Promise<LeaderboardEntry | null> {
    const id = sanitizeId(playerId);
    if (!id) return null;
    try {
      const rows = await this.request<LeaderboardRecord[]>(
        `leaderboard?player_id=eq.${encodeURIComponent(id)}&limit=1`,
      );
      if (!Array.isArray(rows) || rows.length === 0) return null;
      return toEntry(rows[0]);
    } catch {
      return this.fallback.getPlayer(id);
    }
  }

  public async getTop(
    options: { scope?: 'weekly' | 'all'; weekKey?: string; limit?: number } = {},
  ): Promise<LeaderboardEntry[]> {
    const scope = options.scope === 'all' ? 'all' : 'weekly';
    const weekKey = options.weekKey ?? getCurrentWeekKey();
    const limit = Math.max(1, Math.min(100, Math.floor(options.limit ?? 25)));
    try {
      const filter = scope === 'weekly' ? `&week_key=eq.${encodeURIComponent(weekKey)}` : '';
      const rows = await this.request<Array<Record<string, unknown>>>(
        `leaderboard?select=*${filter}&order=elo.desc,wins.desc&limit=${limit}`,
      );
      return rows.map((row) =>
        toEntry({
          playerId: sanitizeId(String(row.player_id ?? row.playerId ?? '')),
          name: sanitizeName(String(row.name ?? 'Oyuncu')),
          elo: Math.max(100, Math.round(Number(row.elo) || DEFAULT_ELO)),
          wins: Math.max(0, Math.floor(Number(row.wins) || 0)),
          losses: Math.max(0, Math.floor(Number(row.losses) || 0)),
          streak: Math.max(0, Math.floor(Number(row.streak) || 0)),
          bestStreak: Math.max(0, Math.floor(Number(row.best_streak ?? row.bestStreak) || 0)),
          weekKey: String(row.week_key ?? row.weekKey ?? weekKey),
          updatedAt: Number(row.updated_at ?? row.updatedAt) || Date.now(),
        }),
      );
    } catch {
      return this.fallback.getTop(options);
    }
  }

  public async recordRankedResult(input: {
    winnerId: string;
    winnerName: string;
    loserId: string;
    loserName: string;
    weekKey?: string;
    now?: number;
  }): Promise<{
    winner: LeaderboardEntry;
    loser: LeaderboardEntry;
    deltaWin: number;
    deltaLoss: number;
  }> {
    const localRes = await this.fallback.recordRankedResult(input);
    try {
      const rows = [localRes.winner, localRes.loser].map((e) => ({
        player_id: e.playerId,
        name: e.name,
        elo: e.elo,
        wins: e.wins,
        losses: e.losses,
        streak: e.streak,
        best_streak: e.bestStreak,
        week_key: e.weekKey,
        updated_at: e.updatedAt,
      }));
      await this.request('leaderboard?on_conflict=player_id', {
        method: 'POST',
        body: JSON.stringify(rows),
      });
    } catch {
      // Yerel depo güncellendi; uzak senkron geçici olarak atlandı
    }
    return localRes;
  }
}

export function createLeaderboardStore(): LeaderboardStore {
  const local = new LocalLeaderboardStore();
  const supaUrl = process.env.SUPABASE_URL?.trim();
  const supaKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (supaUrl && supaKey) {
    try {
      const parsed = new URL(supaUrl);
      if (parsed.protocol === 'https:') {
        return new SupabaseLeaderboardStore(supaUrl, supaKey, local);
      }
    } catch {
      // Geçersiz URL ise yerel depoya dön
    }
  }
  return local;
}
