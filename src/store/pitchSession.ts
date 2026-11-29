import { create } from 'zustand';
import type { PitchApiClient } from '../utils/pitchApi';
import type { PitchLeague, StatsDataset } from '../types/stats';

/**
 * The visitor's PitchAPI connection, shared by Stats Analysis and the tactics board.
 * Memory only: the key is never persisted, and a reload clears it.
 */
type PitchSession = {
  client: PitchApiClient | null;
  leagues: PitchLeague[];
  /** Last season imported in Stats Analysis with the key, offered to the board as a stats source. */
  imported: StatsDataset | null;
  connect: (client: PitchApiClient, leagues: PitchLeague[]) => void;
  setImported: (dataset: StatsDataset | null) => void;
  disconnect: () => void;
};

export const usePitchSession = create<PitchSession>((set, get) => ({
  client: null,
  leagues: [],
  imported: null,
  connect: (client, leagues) => {
    const previous = get().client;
    if (previous && previous !== client) previous.disconnect();
    set({ client, leagues });
  },
  setImported: imported => set({ imported }),
  disconnect: () => {
    get().client?.disconnect();
    set({ client: null, leagues: [], imported: null });
  },
}));
