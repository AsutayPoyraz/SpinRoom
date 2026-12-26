export const STORAGE_KEY_CUSTOM_DESIGN = 'spinroom.customDesign';

export type RubberVisualColorId =
  | 'default'
  | 'red'
  | 'black'
  | 'blue'
  | 'green'
  | 'purple'
  | 'pink';

export type TableEmblemId = 'none' | 'anchor' | 'star' | 'crown';

export interface CustomDesignState {
  edgeTapeText: string; // max 14 chars, sanitized
  edgeTapeColor: string; // #rrggbb
  edgeTapeTextColor: string; // #rrggbb
  rubberColorId: RubberVisualColorId;
  tableRimColor: string; // #rrggbb
  tableMonogram: string; // max 12 chars, sanitized
  tableEmblem: TableEmblemId;
}

export const RUBBER_COLOR_OPTIONS: readonly {
  id: RubberVisualColorId;
  label: string;
  hex: number | null;
  css: string;
}[] = [
  { id: 'default', label: 'Varsayılan', hex: null, css: '#b92624' },
  { id: 'red', label: 'Kırmızı', hex: 0xc22b26, css: '#c22b26' },
  { id: 'black', label: 'Siyah', hex: 0x1c1f24, css: '#1c1f24' },
  { id: 'blue', label: 'Boğaz Mavisi', hex: 0x1e60b8, css: '#1e60b8' },
  { id: 'green', label: 'Zümrüt', hex: 0x1b8a4b, css: '#1b8a4b' },
  { id: 'purple', label: 'Mürdüm', hex: 0x7c3aed, css: '#7c3aed' },
  { id: 'pink', label: 'Mercan Pembe', hex: 0xdb3a7a, css: '#db3a7a' },
] as const;

export const TABLE_RIM_PRESETS: readonly { label: string; hex: string }[] = [
  { label: 'Klasik Beyaz', hex: '#f2f5f8' },
  { label: 'Altın Pirinç', hex: '#d4af5f' },
  { label: 'Turkuaz', hex: '#2dd4bf' },
  { label: 'Mercan', hex: '#fb7185' },
  { label: 'Gece Lacivert', hex: '#38bdf8' },
] as const;

export const DEFAULT_CUSTOM_DESIGN: CustomDesignState = {
  edgeTapeText: 'SPINROOM',
  edgeTapeColor: '#182230',
  edgeTapeTextColor: '#f5d07a',
  rubberColorId: 'default',
  tableRimColor: '#f2f5f8',
  tableMonogram: 'YALI',
  tableEmblem: 'anchor',
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return HEX_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function sanitizeLabelText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f<>`'"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeCustomDesignState(raw: unknown): CustomDesignState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CUSTOM_DESIGN };
  const obj = raw as Record<string, unknown>;
  const validRubbers = new Set<string>(RUBBER_COLOR_OPTIONS.map((r) => r.id));
  const validEmblems = new Set<string>(['none', 'anchor', 'star', 'crown']);

  const rubberColorId =
    typeof obj.rubberColorId === 'string' && validRubbers.has(obj.rubberColorId)
      ? (obj.rubberColorId as RubberVisualColorId)
      : DEFAULT_CUSTOM_DESIGN.rubberColorId;

  const tableEmblem =
    typeof obj.tableEmblem === 'string' && validEmblems.has(obj.tableEmblem)
      ? (obj.tableEmblem as TableEmblemId)
      : DEFAULT_CUSTOM_DESIGN.tableEmblem;

  return {
    edgeTapeText: sanitizeLabelText(obj.edgeTapeText, 14),
    edgeTapeColor: sanitizeHexColor(obj.edgeTapeColor, DEFAULT_CUSTOM_DESIGN.edgeTapeColor),
    edgeTapeTextColor: sanitizeHexColor(obj.edgeTapeTextColor, DEFAULT_CUSTOM_DESIGN.edgeTapeTextColor),
    rubberColorId,
    tableRimColor: sanitizeHexColor(obj.tableRimColor, DEFAULT_CUSTOM_DESIGN.tableRimColor),
    tableMonogram: sanitizeLabelText(obj.tableMonogram, 12),
    tableEmblem,
  };
}

export function loadCustomDesignState(): CustomDesignState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_DESIGN);
    if (!raw) return { ...DEFAULT_CUSTOM_DESIGN };
    return sanitizeCustomDesignState(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CUSTOM_DESIGN };
  }
}

export function saveCustomDesignState(state: CustomDesignState): void {
  try {
    localStorage.setItem(STORAGE_KEY_CUSTOM_DESIGN, JSON.stringify(sanitizeCustomDesignState(state)));
  } catch {
    // quota / private mode
  }
}

export function resolveRubberColorHex(
  baseRubberHex: number,
  colorId: RubberVisualColorId,
): number {
  const opt = RUBBER_COLOR_OPTIONS.find((r) => r.id === colorId);
  return opt && opt.hex !== null ? opt.hex : baseRubberHex;
}

export interface NetTableCustomTheme {
  rimColor: string;
  monogram: string;
  emblem: TableEmblemId;
}

export function sanitizeTableTheme(raw: unknown): NetTableCustomTheme {
  if (!raw || typeof raw !== 'object') {
    return {
      rimColor: DEFAULT_CUSTOM_DESIGN.tableRimColor,
      monogram: '',
      emblem: 'none',
    };
  }
  const obj = raw as Record<string, unknown>;
  const validEmblems = new Set<string>(['none', 'anchor', 'star', 'crown']);
  return {
    rimColor: sanitizeHexColor(obj.rimColor, DEFAULT_CUSTOM_DESIGN.tableRimColor),
    monogram: sanitizeLabelText(obj.monogram, 12),
    emblem:
      typeof obj.emblem === 'string' && validEmblems.has(obj.emblem)
        ? (obj.emblem as TableEmblemId)
        : 'none',
  };
}
