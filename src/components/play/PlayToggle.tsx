import { usePlayStore } from '@/stores/playStore';
import { useEditorStore } from '@/stores/editorStore';

/** Небольшая полупрозрачная кнопка входа в кубический режим. */
export function PlayToggle() {
  const enter = () => {
    const e = useEditorStore.getState();
    if (e.mode !== '3d') e.setMode('3d');
    usePlayStore.getState().enter({ left: e.leftOpen, right: e.rightOpen });
    e.setPanels(false, false);
    e.setSelection([]);
    e.setTool('select');
  };
  return (
    <button
      aria-label="Режим «Майнкрафт»: ходить по городу и строить из блоков" title="Режим «Майнкрафт»"
      onClick={enter}
      className="compact-control absolute left-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-ink-900/40 text-[15px] opacity-45 backdrop-blur-sm hover:opacity-90 active:opacity-100"
    >
      <span aria-hidden>⛏</span>
    </button>
  );
}
