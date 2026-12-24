import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { ColorPreference, RoomSettings, TimeCategory, TimeControl } from '../../shared/protocol.js';

interface CreateRoomModalProps {
  onClose: () => void;
  onCreate: (settings: Omit<RoomSettings, 'isRanked'>) => void;
}

const PRESETS: { id: string; tc: TimeControl }[] = [
  { id: '3+2', tc: { category: 'blitz', initialMs: 3 * 60_000, incrementMs: 2_000, label: '3+2 Blitz' } },
  { id: '5+0', tc: { category: 'blitz', initialMs: 5 * 60_000, incrementMs: 0, label: '5+0 Blitz' } },
  { id: '10+0', tc: { category: 'rapid', initialMs: 10 * 60_000, incrementMs: 0, label: '10+0 Rapid' } },
  { id: '15+10', tc: { category: 'rapid', initialMs: 15 * 60_000, incrementMs: 10_000, label: '15+10 Rapid' } },
  { id: '30+0', tc: { category: 'classical', initialMs: 30 * 60_000, incrementMs: 0, label: '30+0 Classical' } },
  { id: 'untimed', tc: { category: 'untimed', initialMs: 0, incrementMs: 0, label: 'Untimed' } },
  { id: 'custom', tc: { category: 'custom', initialMs: 10 * 60_000, incrementMs: 5_000, label: 'Custom' } },
];

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({ onClose, onCreate }) => {
  const [presetId, setPresetId] = useState('10+0');
  const [customMinutes, setCustomMinutes] = useState(10);
  const [customIncrement, setCustomIncrement] = useState(5);
  const [colorPreference, setColorPreference] = useState<ColorPreference>('random');
  const [allowTakebacks, setAllowTakebacks] = useState(true);
  const [isPublic, setIsPublic] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let timeControl: TimeControl;
    if (presetId === 'custom') {
      const mins = Math.max(1, Math.min(180, customMinutes));
      const inc = Math.max(0, Math.min(120, customIncrement));
      const cat: TimeCategory = mins <= 5 ? 'blitz' : mins <= 20 ? 'rapid' : 'classical';
      timeControl = {
        category: cat,
        initialMs: mins * 60_000,
        incrementMs: inc * 1000,
        label: `${mins}+${inc} Custom`,
      };
    } else {
      timeControl = PRESETS.find((p) => p.id === presetId)!.tc;
    }

    onCreate({
      rulesetId: 'standard-chess',
      modifiers: [],
      timeControl,
      colorPreference,
      allowTakebacks,
      isPublic,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Create Multiplayer Room</h2>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.9rem' }}>
            <span>Game Mode / Ruleset</span>
            <select className="select" value="standard-chess" disabled>
              <option value="standard-chess">Standard Chess (Classic FIDE)</option>
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.9rem' }}>
            <span>Time Control</span>
            <select className="select" value={presetId} onChange={(e) => setPresetId(e.target.value)}>
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.tc.label}
                </option>
              ))}
            </select>
          </label>

          {presetId === 'custom' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem' }}>
                <span>Minutes per side</span>
                <input
                  type="number"
                  className="input"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Number(e.target.value))}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem' }}>
                <span>Increment (sec)</span>
                <input
                  type="number"
                  className="input"
                  min={0}
                  max={120}
                  value={customIncrement}
                  onChange={(e) => setCustomIncrement(Number(e.target.value))}
                />
              </label>
            </div>
          )}

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.9rem' }}>
            <span>Play As</span>
            <select
              className="select"
              value={colorPreference}
              onChange={(e) => setColorPreference(e.target.value as ColorPreference)}
            >
              <option value="random">Random Color</option>
              <option value="white">White</option>
              <option value="black">Black</option>
            </select>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem' }}>
            <input
              type="checkbox"
              checked={allowTakebacks}
              onChange={(e) => setAllowTakebacks(e.target.checked)}
            />
            <span>Allow takeback requests</span>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem' }}>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
            />
            <span>List room in Public Lobby</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Room
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
