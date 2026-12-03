import {
  categorySettings,
  categoryTitle,
  categoryDescription,
} from "./presentation";
import { useMemo, useState } from "react";
import type { Store } from "./model";
import { categoryOf, normalizeText } from "./movement-categories";
import { canonicalCategory, canonicalCategories } from "./category-labels";
export default function CategoryOverview({
  store,
  catalog,
  onSave,
}: {
  store: Store;
  catalog: string[];
  onSave: (s: Store) => Promise<void>;
}) {
  const [editing, setEditing] = useState(""),
    [editName, setEditName] = useState(""),
    [editDescription, setEditDescription] = useState("");
  const presentation = categorySettings(store);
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
      normalizeText(
        categoryTitle(presentation, c) +
          " " +
          categoryDescription(presentation, c),
      ).includes(normalizeText(query)) &&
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
            placeholder="Nome o descrizione"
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
                <strong>{categoryTitle(presentation, c)}</strong>
                <small>
                  {custom ? "Personalizzata" : "Standard"} · {count.movements}{" "}
                  movimenti · {count.rules} regole
                </small>
                <p>{categoryDescription(presentation, c)}</p>
              </div>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setEditing(c);
                  setEditName(categoryTitle(presentation, c));
                  setEditDescription(categoryDescription(presentation, c));
                  setError("");
                }}
              >
                Modifica categoria
              </button>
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
      {editing && (
        <form
          className="conflict-panel category-editor"
          aria-label="Modifica categoria"
          onSubmit={async (e) => {
            e.preventDefault();
            const name = editName.trim(),
              description = editDescription.trim();
            if (!name || name.length > 100 || description.length > 500) {
              setError(
                "Nome obbligatorio (massimo 100 caratteri), descrizione massimo 500.",
              );
              return;
            }
            if (
              catalog.some(
                (c) =>
                  c !== editing &&
                  (normalizeText(categoryTitle(presentation, c)) ===
                    normalizeText(name) ||
                    normalizeText(c) === normalizeText(name)),
              )
            ) {
              setError("Esiste già una categoria con questo nome.");
              return;
            }
            setBusy(true);
            setError("");
            try {
              await onSave({
                ...store,
                categoryPresentation: {
                  ...presentation,
                  [editing]: { name, description },
                },
              });
              setEditing("");
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>Modifica categoria</h3>
          <p>
            Nome e descrizione cambiano in tutta l’app. Movimenti, regole e
            riconoscimento conservano lo stesso riferimento.
          </p>
          <label>
            Nome categoria
            <input
              required
              maxLength={100}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </label>
          <label>
            Descrizione categoria
            <textarea
              maxLength={500}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </label>
          <div className="form-actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setEditing("")}
            >
              Annulla modifica categoria
            </button>
            <button className="primary" disabled={busy}>
              Salva categoria
            </button>
          </div>
        </form>
      )}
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
        Puoi modificare nome e descrizione anche delle categorie standard. Per
        unire categorie usa l’accorpamento con anteprima; nessun movimento viene
        eliminato.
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
