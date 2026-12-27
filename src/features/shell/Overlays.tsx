import { CommandPalette } from '@/features/palette/CommandPalette';
import { ProjectsDialog } from '@/features/projects/ProjectsDialog';
import { TemplatesDialog } from '@/features/projects/TemplatesDialog';
import { SettingsDialog } from '@/features/settings/SettingsDialog';
import { Notices } from './Notices';

/** Everything that appears on top of the workbench. It loads after the editor, because nobody needs it to start typing. */
export default function Overlays() {
  return (
    <>
      <CommandPalette />
      <SettingsDialog />
      <ProjectsDialog />
      <TemplatesDialog />
      <Notices />
    </>
  );
}
