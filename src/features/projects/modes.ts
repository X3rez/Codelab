import { FileCode2, FileType2, PanelsTopLeft, type LucideIcon } from 'lucide-react';
import type { ProjectMode } from '@/core/toolchain/types';

export const MODES: readonly { id: ProjectMode; icon: LucideIcon }[] = [
  { id: 'javascript', icon: FileCode2 },
  { id: 'typescript', icon: FileType2 },
  { id: 'web', icon: PanelsTopLeft },
];

export const modeIcon = (mode: ProjectMode): LucideIcon => MODES.find((item) => item.id === mode)?.icon ?? FileCode2;
