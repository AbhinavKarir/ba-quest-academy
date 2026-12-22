import type { BoardKind } from './board-keys.mjs';
export declare function contentItems(): { kind: BoardKind; id: string; key: string; points: number }[];
export declare function boardWords(): { word: string; reserved: boolean; prefix: boolean; whole_only: boolean }[];
export declare function buildItemsSql(): string;
