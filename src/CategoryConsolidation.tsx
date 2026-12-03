import { useCategoryPresentation, displayDate } from "./presentation";
import { canonicalCategory } from "./category-labels";
import { useState, useEffect } from "react";
import type { Store } from "./model";
import { categoryOf } from "./movement-categories";
import {
  consolidateCategory,
  defaultMovementCategories,
} from "./movement-catalog";
export default function CategoryConsolidation({
  store,
  catalog,
  onSave,
  hidden,
}: {
  store: Store;
  catalog: string[];
  onSave: (s: Store) => Promise<void>;
  hidden: boolean;
}) {
  const { title: categoryTitle } = useCategoryPresentation();
  const [source, setSource] = useState(""),
    [target, setTarget] = useState(""),
    [preview, setPreview] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    setPreview(false);
  }, [store]);
  const rows = store.movements.filter((m) => categoryOf(m) === source),
    rules = (store.rules || []).filter(
      (r) => canonicalCategory(r.category) === source,
    );
  return (
    <details className="category-consolidation">
      <summary>Riordina categorie duplicate o storiche</summary>
      <p>
        Le etichette bancarie non vengono accorpate automaticamente: “Tempo
        libero e varie” può contenere uscite diverse. Controlla le righe prima
        di unirle. Per riclassificare solo alcune operazioni usa la selezione
        nel registro.
      </p>
      <div className="bulk-grid">
        <label>
          Categoria da accorpare
          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPreview(false);
            }}
          >
            <option value="">Scegli categoria</option>
            {catalog.map((c) => (
              <option key={c} value={c}>
                {categoryTitle(c)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Categoria di destinazione
          <select
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              setPreview(false);
            }}
          >
            <option value="">Scegli categoria</option>
            {catalog
              .filter((c) => c !== source && c !== "Da categorizzare")
              .map((c) => (
                <option key={c} value={c}>
                  {categoryTitle(c)}
                </option>
              ))}
          </select>
        </label>
      </div>
      <button
        className="secondary"
        disabled={busy || !source || !target || source === target}
        onClick={() => {
          setError("");
          setPreview(true);
        }}
      >
        Anteprima accorpamento
      </button>
      {preview && (
        <section className="bulk-preview" aria-label="Anteprima accorpamento">
          <h3>
            {categoryTitle(source)} → {categoryTitle(target)}
          </h3>
          <p>
            {rows.length} movimenti e {rules.length} regole. Importi, tipi, date
            e conti non cambiano. Le categorie originali della banca restano nei
            dettagli. Le correzioni verranno protette nelle reimportazioni.
          </p>
          {defaultMovementCategories.includes(source) && (
            <p>
              È una categoria standard: resterà disponibile nel catalogo, anche
              senza movimenti.
            </p>
          )}
          <p>
            L’accorpamento riguarda lo storico e le regole attuali, non crea una
            regola generale per i futuri file bancari.
          </p>
          <ul>
            {rows.map((m) => (
              <li key={m.id}>
                {displayDate(m.date)} ·{" "}
                {hidden ? "Descrizione nascosta" : m.description} · {m.currency}
              </li>
            ))}
          </ul>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await onSave(consolidateCategory(store, source, target));
                setPreview(false);
                setSource("");
                setTarget("");
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Salvataggio…" : "Conferma accorpamento"}
          </button>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => setPreview(false)}
          >
            Annulla accorpamento
          </button>
        </section>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </details>
  );
}
