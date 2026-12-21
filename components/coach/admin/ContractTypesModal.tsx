'use client';

import { useState } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { authFetch } from '@/lib/auth-fetch';
import { confirm } from '@/lib/confirm';
import { MAX_CONTRACT_MONTHS, type GymContractType } from '@/types/membership';

/** Add / rename / delete the options in the "Contract type" dropdown. */
export default function ContractTypesModal({
  types,
  onClose,
  onChanged,
}: {
  types: GymContractType[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [label, setLabel] = useState('');
  const [months, setMonths] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [saving, setSaving] = useState(false);

  // Returns true on success; shows the server's reason otherwise.
  const send = async (url: string, method: string, body: object | null, success: string) => {
    setSaving(true);
    try {
      const res = await authFetch(url, { method, ...(body && { body: JSON.stringify(body) }) });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Something went wrong');
        return false;
      }
      toast.success(success);
      await onChanged();
      return true;
    } catch (err) {
      console.error(err);
      toast.error('Something went wrong');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = async () => {
    const ok = await send('/api/coach/contract-types', 'POST', { label, months: Number(months) }, 'Contract type added');
    if (ok) { setLabel(''); setMonths(''); }
  };

  const handleRename = async (key: string) => {
    const ok = await send(`/api/coach/contract-types/${key}`, 'PATCH', { label: editLabel }, 'Renamed');
    if (ok) setEditingKey(null);
  };

  const handleDelete = async (t: GymContractType) => {
    if (!await confirm({
      title: 'Delete contract type',
      message: `Delete "${t.label}"? It will no longer be selectable.`,
      confirmText: 'Delete',
      variant: 'danger',
    })) return;
    await send(`/api/coach/contract-types/${t.key}`, 'DELETE', null, 'Deleted');
  };

  return (
    <div className='fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4'>
      <div className='bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-hidden flex flex-col'>
        <div className='bg-[#178da6] text-white p-4 flex items-center justify-between'>
          <h2 className='text-lg font-bold'>Contract Types</h2>
          <button onClick={onClose} className='p-1 hover:bg-white/20 rounded' aria-label='Close'>
            <X size={20} />
          </button>
        </div>

        <div className='flex-1 overflow-y-auto p-5 space-y-5'>
          <div className='space-y-1.5'>
            {types.map(t => (
              <div key={t.key} className='flex items-center gap-2 px-3 py-2 border border-gray-200 rounded'>
                {editingKey === t.key ? (
                  <>
                    <input
                      type='text'
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && editLabel.trim() && !saving) handleRename(t.key); }}
                      aria-label='Contract type name'
                      autoFocus
                      className='flex-1 min-w-0 px-2 py-1 border border-gray-300 rounded text-sm text-gray-900'
                    />
                    <button
                      onClick={() => handleRename(t.key)}
                      disabled={saving || !editLabel.trim()}
                      className='p-1.5 text-green-700 hover:bg-green-50 disabled:opacity-40 rounded transition'
                      title='Save name'
                    >
                      <Check size={16} />
                    </button>
                    <button
                      onClick={() => setEditingKey(null)}
                      className='p-1.5 text-gray-400 hover:bg-gray-100 rounded transition'
                      title='Cancel'
                    >
                      <X size={16} />
                    </button>
                  </>
                ) : (
                  <>
                    <span className='flex-1 min-w-0 text-sm text-gray-900'>{t.label}</span>
                    <span className='text-xs text-gray-500 whitespace-nowrap'>
                      {t.months} {t.months === 1 ? 'month' : 'months'}
                    </span>
                    <button
                      onClick={() => { setEditingKey(t.key); setEditLabel(t.label); }}
                      className='p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition'
                      title='Rename'
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(t)}
                      disabled={saving}
                      className='p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition'
                      title='Delete'
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>

          <div className='border-t pt-4'>
            <h3 className='text-sm font-medium text-gray-700 mb-2'>Add a contract type</h3>
            <div className='flex gap-2'>
              <input
                type='text'
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder='e.g. 3 months (paid upfront)'
                aria-label='New contract type name'
                className='flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900'
              />
              <input
                type='number'
                min={1}
                max={MAX_CONTRACT_MONTHS}
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                placeholder='Months'
                aria-label='Length in months'
                className='w-24 px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900'
              />
              <button
                onClick={handleAdd}
                disabled={saving || !label.trim() || !months}
                className='px-4 py-2 bg-[#178da6] hover:bg-[#14758c] disabled:bg-[#178da6]/50 text-white text-sm rounded-md transition'
              >
                Add
              </button>
            </div>
            <p className='text-xs text-gray-500 mt-2'>
              Months sets the end date and can&apos;t be changed later. A type that a membership uses can&apos;t be deleted.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
