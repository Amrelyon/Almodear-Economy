import React, { useState } from 'react';
import { Plus, Save, Send, Trash2, X } from 'lucide-react';
import { BatchPaymentPreset, UserProfile } from '../types/almodear';

interface BatchPaymentModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  allUsers: UserProfile[];
  presets: BatchPaymentPreset[];
  onSavePreset: (preset: BatchPaymentPreset) => void;
  onExecuteBatch: (
    recipients: { almUid: string; name: string; hours: number; roleNote: string }[],
    label: string
  ) => void;
  initialPresetName?: string;
  initialRecipients?: { almUid: string; name: string; hours: number; roleNote: string }[];
}

export const BatchPaymentModal: React.FC<BatchPaymentModalProps> = ({
  open,
  onClose,
  currentUser,
  allUsers,
  presets,
  onSavePreset,
  onExecuteBatch,
  initialPresetName,
  initialRecipients,
}) => {
  const [presetName, setPresetName] = useState(
    initialPresetName || 'Investors & Associates Payout'
  );
  const [rows, setRows] = useState<
    { almUid: string; name: string; hours: number; roleNote: string }[]
  >(
    initialRecipients && initialRecipients.length > 0
      ? initialRecipients
      : [
          {
            almUid: allUsers.find((u) => u.almUid !== currentUser.almUid)?.almUid || 'ALM-2',
            name: allUsers.find((u) => u.almUid !== currentUser.almUid)?.name || 'Layla Mansour',
            hours: 10,
            roleNote: 'Associate',
          },
        ]
  );
  const [statusMsg, setStatusMsg] = useState('');

  if (!open) return null;

  const totalHours = rows.reduce((sum, r) => sum + Number(r.hours || 0), 0);

  const handleLoadPreset = (preset: BatchPaymentPreset) => {
    setPresetName(preset.name);
    setRows(preset.recipients.map((r) => ({ ...r })));
    setStatusMsg(`Loaded saved batch "${preset.name}".`);
  };

  const handleAddRow = () => {
    const candidate = allUsers.find(
      (u) => u.almUid !== currentUser.almUid && !rows.some((r) => r.almUid === u.almUid)
    ) || allUsers.find((u) => u.almUid !== currentUser.almUid);
    setRows((prev) => [
      ...prev,
      {
        almUid: candidate?.almUid || 'ALM-2',
        name: candidate?.name || 'Member',
        hours: 5,
        roleNote: 'Investor',
      },
    ]);
  };

  const handleSave = () => {
    if (!presetName.trim() || rows.length === 0) return;
    onSavePreset({
      id: `bp-${Date.now()}`,
      name: presetName.trim(),
      recipients: rows,
      createdAt: new Date().toISOString().slice(0, 10),
    });
    setStatusMsg(`Saved batch dialog "${presetName.trim()}".`);
  };

  const handleSend = () => {
    const selfRow = rows.find((r) => r.almUid === currentUser.almUid);
    if (selfRow) {
      setStatusMsg(`Blocked: ${currentUser.almUid} cannot batch-pay itself.`);
      return;
    }
    onExecuteBatch(rows, presetName);
    setStatusMsg(`Dispatched ${totalHours.toFixed(2)}h across ${rows.length} recipients.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-[#C5A45E]/45 bg-white dark:bg-[#232323] text-black dark:text-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold">Saved Batch Payment Dialog</h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              Pay investors, associates, or scope leaders in one saved batch
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Close batch dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {presets.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                Saved Batch Presets
              </div>
              <div className="flex flex-wrap gap-2">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleLoadPreset(p)}
                    className="px-3 py-1.5 rounded-lg border border-[#C5A45E]/45 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-medium hover:border-[#9E7B32] transition-colors whitespace-nowrap"
                  >
                    {p.name} ({p.recipients.length})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Batch Dialog Name
            </label>
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Recipients</span>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-1.5 rounded-lg bg-[#9E7B32] text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-[#846526]"
              >
                <Plus className="w-3.5 h-3.5" /> Add Recipient
              </button>
            </div>
            <div className="space-y-2">
              {rows.map((row, idx) => (
                <div
                  key={`${row.almUid}-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60"
                >
                  <select
                    value={row.almUid}
                    onChange={(e) => {
                      const found = allUsers.find((u) => u.almUid === e.target.value);
                      setRows((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? { ...r, almUid: e.target.value, name: found?.name || e.target.value }
                            : r
                        )
                      );
                    }}
                    className="sm:col-span-4 h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
                  >
                    {allUsers.map((u) => (
                      <option key={u.uid} value={u.almUid}>
                        {u.almUid} · {u.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={row.roleNote}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, roleNote: e.target.value } : r))
                      )
                    }
                    placeholder="Role / Share Note"
                    className="sm:col-span-4 h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
                  />
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={row.hours}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, hours: Number(e.target.value) } : r
                        )
                      )
                    }
                    className="sm:col-span-3 h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 h-9 flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-500/10"
                    aria-label="Remove recipient"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {statusMsg && (
            <div className="p-3 rounded-lg border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] text-xs font-medium">
              {statusMsg}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#C5A45E]/30 bg-[#FAF6EC] dark:bg-[#2A261E] flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-semibold tabular-nums">
            Total Batch Payout: {totalHours.toFixed(2)} hrs
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-lg border border-[#9E7B32] text-[#8E6D28] dark:text-[#E4C57F] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#9E7B32]/10 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" /> Save Dialog
            </button>
            <button
              type="button"
              onClick={handleSend}
              className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526] whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" /> Pay Batch Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
