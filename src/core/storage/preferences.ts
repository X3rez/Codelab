import type { StateStorage } from 'zustand/middleware';

/** localStorage that never throws: private windows and full disks only lose preferences. */
export const preferences: StateStorage = {
  getItem(name) {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem(name, value) {
    try {
      localStorage.setItem(name, value);
    } catch {
      // The preference stays active for this session.
    }
  },
  removeItem(name) {
    try {
      localStorage.removeItem(name);
    } catch {
      // Nothing to remove.
    }
  },
};
