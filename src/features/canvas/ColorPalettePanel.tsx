import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  deletePalette,
  listPalettes,
  savePalette,
} from '@/db/repositories/paletteRepository';
import { getSettings, updateSettings } from '@/db/repositories/settingsRepository';
import {
  DEFAULT_SWATCHES,
  pushRecentColor,
} from '@/features/canvas/paletteConstants';
import { normalizeHexColor } from '@/lib/validation';
import { createUuid } from '@/lib/format';
import type { DrawingPalette } from '@/types/models';

interface ColorPalettePanelProps {
  activeColor: string;
  onSelectColor: (hex: string) => void;
}

export function ColorPalettePanel({
  activeColor,
  onSelectColor,
}: ColorPalettePanelProps) {
  const [hexInput, setHexInput] = useState(activeColor);
  const [hexError, setHexError] = useState<string | null>(null);
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [palettes, setPalettes] = useState<DrawingPalette[]>([]);

  const [newPaletteName, setNewPaletteName] = useState('');
  const [editingPalette, setEditingPalette] = useState<DrawingPalette | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    setHexInput(activeColor);
  }, [activeColor]);

  useEffect(() => {
    void Promise.all([getSettings(), listPalettes()]).then(
      ([settings, savedPalettes]) => {
        setRecentColors(settings.recentColors ?? []);
        setPalettes(savedPalettes);
      }
    );
  }, []);

  const commitColor = async (hex: string) => {
    const valid = normalizeHexColor(hex);
    if (!valid) {
      setHexError('Kode HEX tidak valid (contoh: #B8502F)');
      return;
    }
    setHexError(null);
    onSelectColor(valid);
    const nextRecent = pushRecentColor(recentColors, valid);
    setRecentColors(nextRecent);
    await updateSettings({ recentColors: nextRecent });
  };

  const handleSavePalette = async () => {
    const name = newPaletteName.trim();
    if (!name) return;

    const now = Date.now();
    const baseColors =
      recentColors.length > 0 ? recentColors : [activeColor, ...DEFAULT_SWATCHES.slice(0, 5)];

    if (editingPalette) {
      const updated: DrawingPalette = {
        ...editingPalette,
        name,
        colors: Array.from(new Set([activeColor, ...editingPalette.colors])).slice(0, 10),
        updatedAt: now,
      };
      await savePalette(updated);
      setEditingPalette(null);
    } else {
      const created: DrawingPalette = {
        id: createUuid(),
        name,
        colors: Array.from(new Set([activeColor, ...baseColors])).slice(0, 10),
        createdAt: now,
        updatedAt: now,
      };
      await savePalette(created);
    }

    setNewPaletteName('');
    setShowCreateForm(false);
    setPalettes(await listPalettes());
  };

  const handleDeletePalette = async (id: string) => {
    await deletePalette(id);
    setPalettes(await listPalettes());
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Default Swatches */}
      <div>
        <div className="text-text-secondary font-medium mb-1.5">Warna Dasar</div>
        <div className="flex flex-wrap gap-1.5">
          {DEFAULT_SWATCHES.map((swatch) => {
            const selected = activeColor.toUpperCase() === swatch.toUpperCase();
            return (
              <button
                key={swatch}
                type="button"
                onClick={() => void commitColor(swatch)}
                aria-label={`Pilih warna ${swatch}`}
                className={`w-7 h-7 rounded-lg border transition-transform ${
                  selected
                    ? 'ring-2 ring-accent scale-110 border-text'
                    : 'border-border hover:scale-105'
                }`}
                style={{ backgroundColor: swatch }}
              />
            );
          })}
        </div>
      </div>

      {/* Free color picker + HEX input */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <span className="text-text-secondary">Bebas:</span>
          <input
            type="color"
            value={activeColor}
            onChange={(e) => void commitColor(e.target.value)}
            aria-label="Pemilih warna bebas"
            className="w-8 h-8 rounded cursor-pointer border border-border bg-transparent p-0"
          />
        </label>

        <div className="flex items-center gap-1 flex-1 min-w-[150px]">
          <input
            type="text"
            value={hexInput}
            onChange={(e) => {
              setHexInput(e.target.value);
              setHexError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void commitColor(hexInput);
              }
            }}
            aria-label="Kode warna HEX"
            placeholder="#24221F"
            maxLength={7}
            className="w-24 rounded-lg bg-bg border border-border px-2 py-1 text-xs font-mono text-text"
          />
          <button
            type="button"
            onClick={() => void commitColor(hexInput)}
            className="px-2.5 py-1 rounded-lg border border-border hover:bg-bg text-text font-medium"
          >
            Pakai
          </button>
        </div>
      </div>
      {hexError && <p className="text-accent">{hexError}</p>}

      {/* 8 Recent Colors */}
      {recentColors.length > 0 && (
        <div>
          <div className="text-text-secondary font-medium mb-1">
            8 Warna Terakhir
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recentColors.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => void commitColor(c)}
                aria-label={`Warna terakhir ${c}`}
                className="w-6 h-6 rounded-md border border-border"
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      )}

      {/* User Custom Palettes */}
      <div className="pt-2 border-t border-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-text-secondary font-medium">Palet Saya</span>
          <button
            type="button"
            onClick={() => {
              setEditingPalette(null);
              setNewPaletteName('');
              setShowCreateForm((v) => !v);
            }}
            className="inline-flex items-center gap-1 text-accent font-medium hover:underline"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Simpan Palet</span>
          </button>
        </div>

        {showCreateForm && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newPaletteName}
              onChange={(e) => setNewPaletteName(e.target.value)}
              placeholder="Nama palet..."
              aria-label="Nama palet warna"
              className="flex-1 rounded-lg bg-bg border border-border px-2.5 py-1 text-xs text-text"
            />
            <button
              type="button"
              onClick={() => void handleSavePalette()}
              className="px-2.5 py-1 rounded-lg bg-accent text-accent-text font-semibold"
            >
              Simpan
            </button>
          </div>
        )}

        {palettes.map((p) => (
          <div
            key={p.id}
            className="rounded-lg bg-bg border border-border p-2 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium truncate text-text">{p.name}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingPalette(p);
                    setNewPaletteName(p.name);
                    setShowCreateForm(true);
                  }}
                  aria-label={`Ubah palet ${p.name}`}
                  className="p-1 text-text-secondary hover:text-text"
                >
                  <Pencil className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeletePalette(p.id)}
                  aria-label={`Hapus palet ${p.name}`}
                  className="p-1 text-text-secondary hover:text-accent"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {p.colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => void commitColor(c)}
                  aria-label={`Pilih ${c} dari ${p.name}`}
                  className="w-5 h-5 rounded border border-border"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
