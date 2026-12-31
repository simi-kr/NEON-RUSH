import { X } from 'lucide-react';

interface InstructionsModalProps {
  onClose: () => void;
}

export function InstructionsModal({ onClose }: InstructionsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="instructions-title"
    >
      <div
        className="neon-panel w-full max-w-xl rounded-2xl p-6 sm:p-8 animate-modal-pop text-slate-100 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2
              id="instructions-title"
              className="text-2xl font-bold tracking-tight text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              How to Play
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Survive incoming waves, collect energy crystals, and chase high-score milestones.
            </p>
          </div>
          <button
            onClick={onClose}
            className="btn-neon-ghost w-10 h-10 rounded-xl flex items-center justify-center text-slate-300 shrink-0"
            aria-label="Close instructions"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          <div className="rounded-xl p-3.5 bg-white/[0.04] border border-cyan-400/20">
            <div className="text-xs font-medium text-cyan-300 mb-1">Move Ship</div>
            <div className="text-sm text-white font-semibold">WASD / Arrow Keys</div>
            <div className="text-xs text-slate-400 mt-0.5">Or drag anywhere on mobile</div>
          </div>
          <div className="rounded-xl p-3.5 bg-white/[0.04] border border-pink-400/20">
            <div className="text-xs font-medium text-pink-300 mb-1">Fire Plasma</div>
            <div className="text-sm text-white font-semibold">Hold Spacebar</div>
            <div className="text-xs text-slate-400 mt-0.5">Or hold Fire button on mobile</div>
          </div>
          <div className="rounded-xl p-3.5 bg-white/[0.04] border border-purple-400/20">
            <div className="text-xs font-medium text-purple-300 mb-1">Pause / Resume</div>
            <div className="text-sm text-white font-semibold">Esc or P</div>
            <div className="text-xs text-slate-400 mt-0.5">Instant freeze anytime</div>
          </div>
          <div className="rounded-xl p-3.5 bg-white/[0.04] border border-slate-400/20">
            <div className="text-xs font-medium text-slate-300 mb-1">Sound Toggle</div>
            <div className="text-sm text-white font-semibold">M Key</div>
            <div className="text-xs text-slate-400 mt-0.5">Or click the speaker icon</div>
          </div>
        </div>

        {/* Threats & Pickups */}
        <div className="border-t border-white/10 pt-5 space-y-3">
          <h3 className="text-sm font-semibold text-white tracking-wide">Field Guide</h3>
          <div className="flex items-center gap-3.5 text-sm">
            <svg width="26" height="26" viewBox="-16 -16 32 32" className="shrink-0" aria-hidden="true">
              <polygon points="0,-13 9,0 0,13 -9,0" fill="#22d3ee" stroke="#ffffff" strokeWidth="1.4" />
              <polygon points="0,-7 4.5,0 0,7 -4.5,0" fill="#ecfeff" />
            </svg>
            <div>
              <span className="font-semibold text-cyan-200">Energy Crystals</span>
              <span className="text-slate-300"> — Build combo multipliers up to x8. Pink crystals pay double.</span>
            </div>
          </div>
          <div className="flex items-center gap-3.5 text-sm">
            <svg width="26" height="26" viewBox="-16 -16 32 32" className="shrink-0" aria-hidden="true">
              <polygon points="-9,-8 1,-12 11,-5 12,6 3,12 -8,9 -13,-1" fill="#312e81" stroke="#c084fc" strokeWidth="1.6" />
            </svg>
            <div>
              <span className="font-semibold text-purple-200">Asteroids</span>
              <span className="text-slate-300"> — Dodge or blast them. Large ones split into two fragments.</span>
            </div>
          </div>
          <div className="flex items-center gap-3.5 text-sm">
            <svg width="26" height="26" viewBox="-16 -16 32 32" className="shrink-0" aria-hidden="true">
              <polygon points="0,12 11,-9 3,-6 0,-12 -3,-6 -11,-9" fill="#be185d" stroke="#f9a8d4" strokeWidth="1.4" />
            </svg>
            <div>
              <span className="font-semibold text-pink-200">Enemy Squadrons</span>
              <span className="text-slate-300"> — Scouts weave, Snipers lock laser lines before firing, and Heavy Cruisers launch 3-shot spreads.</span>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 mt-5 pt-4 text-xs text-slate-300 leading-relaxed">
          You start with <span className="text-white font-semibold">3 Lives</span>. Reaching score milestones triggers a celebration blast, awards bonus points, and restores <span className="text-cyan-300 font-semibold">+1 Life</span> if damaged. Higher difficulty speeds up the game for bigger score multipliers.
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="btn-neon-primary px-6 py-2.5 rounded-xl text-sm font-semibold text-white whitespace-nowrap"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
