import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { Exhibition } from '../../lib/supabase';

interface ExhibitionMultiSelectDropdownProps {
  exhibitions: Exhibition[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  placeholder?: string;
}

export function ExhibitionMultiSelectDropdown({
  exhibitions,
  selectedIds,
  onChange,
  placeholder = 'Search or select exhibitions...',
}: ExhibitionMultiSelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const filtered = exhibitions.filter((ex) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      ex.title.toLowerCase().includes(q) ||
      (ex.location && ex.location.toLowerCase().includes(q))
    );
  });

  const selectedExhibitions = exhibitions.filter((ex) => selectedIds.includes(ex.id));
  const summaryText =
    selectedExhibitions.length === 0
      ? placeholder
      : selectedExhibitions.length === 1
        ? selectedExhibitions[0].title
        : `${selectedExhibitions.length} exhibitions selected (${selectedExhibitions.map((e) => e.title).join(', ')})`;

  const toggleId = (id: string) => {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id]
    );
  };

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <div style={{ position: 'relative' }}>
        <input
          type="text"
          className="form-input"
          value={open ? query : selectedExhibitions.length > 0 ? summaryText : ''}
          placeholder={selectedExhibitions.length > 0 ? summaryText : placeholder}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          style={{
            width: '100%',
            paddingRight: '2.2rem',
            background: '#FFFFFF',
            color: 'var(--color-text)',
          }}
          aria-expanded={open}
        />
        <button
          type="button"
          onClick={() => {
            setOpen((v) => {
              if (v) setQuery('');
              return !v;
            });
          }}
          aria-label="Toggle exhibitions dropdown"
          style={{
            position: 'absolute',
            right: '0.55rem',
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            color: '#57534E',
            cursor: 'pointer',
            padding: 0,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <ChevronDown
            size={16}
            style={{
              transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.15s ease',
            }}
          />
        </button>
      </div>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 50,
            background: '#FFFFFF',
            border: '1px solid #D6D3CB',
            borderRadius: '8px',
            boxShadow: '0 10px 25px rgba(17, 17, 17, 0.14)',
            overflow: 'hidden',
          }}
        >
          {/* Scrollable List (4 visible rows, rest scrollable) */}
          <div style={{ maxHeight: '164px', overflowY: 'auto' }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '0.75rem', textAlign: 'center', fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                No matching exhibitions found.
              </div>
            ) : (
              filtered.map((ex) => {
                const isSelected = selectedIds.includes(ex.id);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => toggleId(ex.id)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                      padding: '0.55rem 0.75rem',
                      minHeight: '41px',
                      border: 'none',
                      borderBottom: '1px solid #F4F3EE',
                      background: isSelected ? '#FFF7F5' : '#FFFFFF',
                      color: '#111111',
                      fontSize: '0.83rem',
                      fontWeight: isSelected ? 700 : 500,
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ex.title}
                      {ex.location ? (
                        <span style={{ color: '#78716C', fontWeight: 400, fontSize: '0.76rem' }}>
                          {' '}· {ex.location}
                        </span>
                      ) : null}
                    </span>
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: '4px',
                        border: isSelected ? '1px solid #E9411B' : '1px solid #D6D3CB',
                        background: isSelected ? '#E9411B' : '#FFFFFF',
                        color: '#FFFFFF',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {isSelected && <Check size={12} />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
