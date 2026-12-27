import { useId, useMemo, useRef, useState } from 'react';
import { Keyboard, Search, X } from 'lucide-react';
import type { Copy } from '../i18n';
import { SHORTCUTS_SHEET } from '../lib/shortcutsSheet';
import DialogPanel from './Dialog';
import { EscHint, useModalKeys } from './ModalKeys';
import Tooltip from './Tooltip';

interface ShortcutsModalProps {
  copy: Copy;
  onClose: () => void;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function KeyChips({ chord }: { chord: string }) {
  const parts = chord.split('+');
  return (
    <span className="shortcuts-sheet-chord">
      {parts.map((part, index) => (
        <span key={`${part}-${index}`} className="shortcuts-sheet-key-part">
          {index > 0 && (
            <span className="shortcuts-sheet-plus" aria-hidden="true">
              +
            </span>
          )}
          <kbd className="shortcuts-sheet-key">{part}</kbd>
        </span>
      ))}
    </span>
  );
}

export default function ShortcutsModal({ copy, onClose }: ShortcutsModalProps) {
  const sheet = copy.shortcutsSheet;
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const needle = normalize(query.trim());

  useModalKeys(true, {
    esc: () => {
      if (query.trim()) {
        setQuery('');
        searchRef.current?.focus();
      } else {
        onClose();
      }
    },
  });

  const groups = useMemo(
    () => SHORTCUTS_SHEET.map((group) => {
      const label = sheet.groups[group.id];
      const entries = group.entries
        .map((entry) => ({
          id: entry.id,
          label: sheet.items[entry.id],
          chords: entry.chords,
        }))
        .filter(
          (entry) =>
            !needle ||
            normalize(entry.label).includes(needle) ||
            entry.chords.some((chord) => normalize(chord).includes(needle)),
        );
      return { id: group.id, label, entries };
    }).filter((group) => group.entries.length > 0),
    [needle, sheet],
  );

  return (
    <DialogPanel
      className="modal shortcuts-sheet"
      labelledBy={titleId}
      onBackdropMouseDown={onClose}
    >
      <header className="shortcuts-sheet-header">
        <span className="shortcuts-sheet-title-icon" aria-hidden="true">
          <Keyboard size={16} />
        </span>
        <div className="shortcuts-sheet-heading">
          <h2 id={titleId}>{sheet.title}</h2>
          <p>{sheet.subtitle}</p>
        </div>
        <Tooltip label={copy.close} placement="left">
          <button
            type="button"
            className="modal-close shortcuts-sheet-close"
            onClick={onClose}
            aria-label={copy.close}
          >
            <X size={16} />
          </button>
        </Tooltip>
      </header>

      <div className="shortcuts-sheet-search" role="search">
        <div className="search-wrap">
          <Search size={14} aria-hidden="true" />
          <input
            ref={searchRef}
            className="search"
            type="search"
            data-focus
            data-focus-ring="none"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={sheet.searchPlaceholder}
            aria-label={sheet.searchLabel}
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              aria-label={copy.clearSearch}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setQuery('');
                searchRef.current?.focus();
              }}
            >
              <X size={13} />
            </button>
          )}
          <span className="search-underline" aria-hidden="true" />
        </div>
      </div>

      <div className="shortcuts-sheet-body">
        {groups.length === 0 ? (
          <p className="shortcuts-sheet-empty" role="status">
            {sheet.noResults}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.id} className="shortcuts-sheet-group" aria-label={group.label}>
              <h3>{group.label}</h3>
              <dl className="shortcuts-sheet-list">
                {group.entries.map((entry) => (
                  <div key={entry.id} className="shortcuts-sheet-row">
                    <dt>{entry.label}</dt>
                    <dd>
                      <span className="shortcuts-sheet-chords">
                        {entry.chords.map((chord, index) => (
                          <span key={chord} className="shortcuts-sheet-chord-group">
                            {index > 0 && (
                              <span className="shortcuts-sheet-or" aria-hidden="true">
                                /
                              </span>
                            )}
                            <KeyChips chord={chord} />
                          </span>
                        ))}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))
        )}
      </div>

      <div className="modal-foot shortcuts-sheet-footer">
        <button type="button" className="btn" onClick={onClose}>
          {copy.close}
          <EscHint />
        </button>
      </div>
    </DialogPanel>
  );
}
