import { useMemo, useState } from "react";
import type { Store } from "./model";
import { categoryOf, normalizeText } from "./movement-categories";
import { canonicalCategory, canonicalCategories } from "./category-labels";
import { categoryHelp } from "./movement-catalog";
export default function CategoryOverview({
  store,
  catalog,
  onSave,
}: {
  store: Store;
  catalog: string[];
  onSave: (s: Store) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState(""),
    [onlyUsed, setOnlyUsed] = useState(false),
    [remove, setRemove] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const counts = useMemo(() => {
    const counts = new Map<string, { movements: number; rules: number }>();
    for (const m of store.movements) {
      const key = categoryOf(m),
        v = counts.get(key) || { movements: 0, rules: 0 };
      v.movements++;
      counts.set(key, v);
    }
    for (const r of store.rules || []) {
      const key = canonicalCategory(r.category),
        v = counts.get(key) || { movements: 0, rules: 0 };
      v.rules++;
      counts.set(key, v);
    }
    return counts;
  }, [store]);
  const rows = catalog.filter(
    (c) =>
      normalizeText(c).includes(normalizeText(query)) &&
      (!onlyUsed || counts.get(c)?.movements || counts.get(c)?.rules),
  );
  return (
    <div className="category-overview">
      <div className="manager-toolbar">
        <label>
          Cerca categoria
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nome categoria"
          />
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={onlyUsed}
            onChange={(e) => setOnlyUsed(e.target.checked)}
          />
          Solo categorie in uso
        </label>
        <span>
          {rows.length} di {catalog.length}
        </span>
      </div>
      <ul className="category-manager-list">
        {(expanded || query || onlyUsed ? rows : rows.slice(0, 6)).map((c) => {
          const count = counts.get(c) || { movements: 0, rules: 0 },
            custom =
              (store.customCategories || []).includes(c) &&
              !canonicalCategories.includes(c);
          return (
            <li key={c}>
              <div>
                <strong>{c}</strong>
                <small>
                  {custom ? "Personalizzata" : "Standard"} · {count.movements}{" "}
                  movimenti · {count.rules} regole
                </small>
                <p>
                  {categoryHelp.find(([name]) => name === c)?.[1] ||
                    "Categoria personalizzata per organizzare le tue operazioni."}
                </p>
              </div>
              {custom && (
                <button
                  className="secondary"
                  disabled={busy || !!count.movements || !!count.rules}
                  title={
                    count.movements || count.rules
                      ? "Accorpa prima movimenti e regole in una categoria di destinazione"
                      : undefined
                  }
                  onClick={() => setRemove(c)}
                >
                  Rimuovi categoria
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!query && !onlyUsed && rows.length > 6 && (
        <button
          className="secondary"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded
            ? "Mostra meno categorie"
            : `Mostra tutte le ${rows.length} categorie`}
        </button>
      )}
      <p className="field-note">
        Per rinominare o rimuovere una categoria in uso, accorpa prima movimenti
        e regole con lo strumento qui sotto. Le categorie standard restano
        sempre disponibili.
      </p>
      {!rows.length && (
        <p className="insight-empty">
          Nessuna categoria corrisponde ai filtri.
        </p>
      )}
      {remove && (
        <section
          className="conflict-panel"
          aria-label="Conferma rimozione categoria"
        >
          <p>
            Rimuovere “{remove}” dal catalogo? Non verrà eliminato alcun
            movimento.
          </p>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => setRemove("")}
          >
            Annulla rimozione
          </button>
          <button
            className="destructive"
            disabled={busy}
            onClick={async () => {
              if (
                store.movements.some((m) => categoryOf(m) === remove) ||
                (store.rules || []).some(
                  (r) => canonicalCategory(r.category) === remove,
                )
              ) {
                setError("Categoria in uso: accorpa prima movimenti e regole.");
                return;
              }
              setBusy(true);
              setError("");
              try {
                await onSave({
                  ...store,
                  customCategories: (store.customCategories || []).filter(
                    (c) => c !== remove,
                  ),
                });
                setRemove("");
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Conferma rimozione categoria
          </button>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
