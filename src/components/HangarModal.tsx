import { Check, Lock, X } from 'lucide-react';
import { SHIP_SKINS } from '../game/config';
import type { SaveData } from '../game/types';
import { ShipPreview } from './ShipPreview';

interface HangarModalProps {
  saveData: SaveData;
  selectedSkinId: string;
  onSelectSkin: (skinId: string) => void;
  onClose: () => void;
}

export function HangarModal({
  saveData,
  selectedSkinId,
  onSelectSkin,
  onClose,
}: HangarModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="hangar-title"
    >
      <div
        className="neon-panel w-full max-w-2xl rounded-2xl p-6 sm:p-8 animate-modal-pop text-slate-100 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="hangar-title"
              className="text-2xl font-bold tracking-tight text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Ship Colors
            </h2>
            <p className="text-sm text-slate-300 mt-1 tabular-nums">
              Best {saveData.bestScore.toLocaleString()} pts · {saveData.totalCrystals.toLocaleString()} total crystals
            </p>
          </div>
          <button
            onClick={onClose}
            className="btn-neon-ghost w-10 h-10 rounded-xl flex items-center justify-center text-slate-300 shrink-0"
            aria-label="Close ship colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SHIP_SKINS.map((skin) => {
            const unlocked = saveData.unlockedSkinIds.includes(skin.id);
            const active = selectedSkinId === skin.id;

            let progress = 1;
            let progressText = '';
            if (!unlocked) {
              if (skin.unlockType === 'best_score') {
                progress = Math.min(1, saveData.bestScore / skin.unlockTarget);
                progressText = `${saveData.bestScore.toLocaleString()} / ${skin.unlockTarget.toLocaleString()}`;
              } else if (skin.unlockType === 'total_crystals') {
                progress = Math.min(1, saveData.totalCrystals / skin.unlockTarget);
                progressText = `${saveData.totalCrystals} / ${skin.unlockTarget}`;
              }
            }

            return (
              <button
                key={skin.id}
                onClick={() => unlocked && onSelectSkin(skin.id)}
                disabled={!unlocked}
                className={`relative rounded-xl p-4 text-left flex flex-col items-center gap-2 transition-all duration-150 border ${
                  active
                    ? 'bg-cyan-400/12 border-cyan-300/80 shadow-[0_0_24px_-6px_rgba(34,211,238,0.55)]'
                    : unlocked
                      ? 'bg-white/[0.04] border-white/15 hover:border-cyan-300/50 hover:bg-white/[0.08]'
                      : 'bg-black/30 border-white/10 opacity-75 cursor-not-allowed'
                }`}
              >
                <div className={`transition-transform duration-150 ${unlocked ? '' : 'grayscale opacity-50'}`}>
                  <ShipPreview skin={skin} size={62} />
                </div>

                <div className="text-center w-full">
                  <div className="text-sm font-semibold text-white flex items-center justify-center gap-1.5">
                    <span className="truncate">{skin.name}</span>
                    {active && <Check className="w-4 h-4 text-cyan-300 shrink-0" />}
                    {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                  </div>

                  {unlocked ? (
                    <div className="text-xs mt-1 text-slate-300">
                      {active ? 'Equipped' : 'Select'}
                    </div>
                  ) : (
                    <div className="mt-1.5 w-full">
                      <div className="text-xs text-slate-400">{skin.unlockLabel}</div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-pink-500"
                          style={{ width: `${Math.round(progress * 100)}%` }}
                        />
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                        {progressText}
                      </div>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="btn-neon-primary px-6 py-2.5 rounded-xl text-sm font-semibold text-white whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
