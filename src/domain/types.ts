export interface PlayedInterval {
  start: number;
  end: number;
}

export interface VideoIdentity {
  bvid: string;
  part: number;
  key: string;
}

export interface ViewingRecord extends VideoIdentity {
  schemaVersion: 1;
  generation: number;
  durationSeconds: number | null;
  foregroundSeconds: number;
  ranges: PlayedInterval[];
  updatedAt: number;
}

export interface ViewingMetrics {
  coveragePercent: number | null;
  coveredSeconds: number;
  durationSeconds: number | null;
  foregroundSeconds: number;
  playheadSeconds: number | null;
}

export interface ExtensionSettings {
  commentStampEnabled: boolean;
  retentionDays: number;
}
