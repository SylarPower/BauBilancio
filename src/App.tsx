import DateInput from "./DateInput";
import {
  CategoryPresentationContext,
  categoryTitle,
  categorySettings,
  displayDate,
  categoryAllowed,
  useCategoryPresentation,
} from "./presentation";
import { categoryHelp } from "./movement-catalog";
import CategoryOverview from "./CategoryOverview";
import Toast from "./Toast";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChartNoAxesCombined,
  Sparkles,
  ArrowLeftRight,
  Wallet,
  Plus,
  Settings2,
  Eye,
  EyeOff,
  Sun,
  Moon,
  X,
  LogOut,
} from "lucide-react";
import Decimal from "decimal.js";
import { cloudRestore, cloudHasSession } from "./cloud";
import AuthGate from "./AuthGate";
import { cloudSave, cloudRead, cloudLogout, cloudUseLoaded } from "./cloud";
import { pref } from "./preferences";
import { uid, today, type Store, type Asset, type Movement } from "./model";
import { isStore } from "./validation";
import {
  emptyBilancio,
  accountBalance,
  newAccount,
  amount,
  validDate,
  classify,
  internalTransfer,
} from "./bilancio";
import { canonicalCategory } from "./category-labels";
import CategoryConsolidation from "./CategoryConsolidation";
import { movementCatalog, upgradeCategoryCatalog } from "./movement-catalog";
import {
  categoryOf,
  kindOf,
  movementKinds,
  normalizeText,
  signExplanation,
  directionOf,
  selectableMovementKinds,
} from "./movement-categories";
import Movements from "./Movements";
import FideuramImporter from "./FideuramImporter";
type Page = "Dashboard" | "Movimenti" | "Insights" | "Conti e categorie";
const nav = [
  { name: "Dashboard" as Page, icon: ChartNoAxesCombined },
  { name: "Movimenti" as Page, icon: ArrowLeftRight },
  { name: "Insights" as Page, icon: Sparkles },
  { name: "Conti e categorie" as Page, icon: Wallet },
];
export default function App({
  authReturn,
}: {
  authReturn?: "signin" | "expired" | null;
}) {
  const [savedStore, setStore] = useState<Store>(emptyBilancio),
    [mode, setMode] = useState<"welcome" | "auth" | "personal">(
      authReturn ? "auth" : "welcome",
    ),
    [page, setPage] = useState<Page>("Dashboard"),
    [modal, setModal] = useState(""),
    [editing, setEditing] = useState<Movement>(),
    [account, setAccount] = useState<Asset>(),
    [hidden, setHidden] = useState(false),
    [theme, setTheme] = useState(
      pref.get("bau-theme") === "amoled" ? "amoled" : "light",
    ),
    [status, setStatus] = useState<"saved" | "saving" | "error">("saved"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [confirmation, setConfirmation] = useState("");
  const [restoringAccess, setRestoringAccess] = useState(
    !authReturn && cloudHasSession(),
  );
  const [accessError, setAccessError] = useState("");
  useEffect(() => {
    if (authReturn || !cloudHasSession()) return;
    let active = true;
    cloudRestore()
      .then((s) => {
        if (active && s) {
          setStore(upgradeCategoryCatalog(s));
          setMode("personal");
        }
      })
      .catch(() => {
        if (active)
          setAccessError(
            "Non riesco a recuperare l’accesso. Controlla la connessione e riprova, oppure accedi di nuovo.",
          );
      })
      .finally(() => {
        if (active) setRestoringAccess(false);
      });
    return () => {
      active = false;
    };
  }, [authReturn]);
  useEffect(() => {
    const dock = document.getElementById("workspace-floating-actions");
    if (!dock) return;
    const measure = () =>
      dock
        .closest<HTMLElement>(".bb-main")
        ?.style.setProperty(
          "--floating-height",
          `${dock.getBoundingClientRect().height}px`,
        );
    const observer = new ResizeObserver(measure);
    observer.observe(dock);
    measure();
    return () => observer.disconnect();
  }, [mode]);
  const [draft, setDraft] = useState<Store>();
  const store = draft || savedStore;
  const pendingCount = draft
    ? draft.movements.filter(
        (m) =>
          JSON.stringify(m) !==
          JSON.stringify(savedStore.movements.find((x) => x.id === m.id)),
      ).length
    : 0;
  useEffect(() => {
    if (!draft) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  const mounted = useRef(true),
    generation = useRef(0),
    busy = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    pref.set("bau-theme", theme);
  }, [theme]);
  const personal = mode === "personal",
    legacy = personal && store.bilancioVersion !== 1,
    locked = personal && status !== "saved";
  const fmt = (v: Decimal | string | null, currency = "EUR") =>
    hidden
      ? "••••••"
      : v === null
        ? "Non disponibile"
        : new Intl.NumberFormat("it-IT", {
            style: "currency",
            currency,
          }).format(Number(v.toString()));
  function close() {
    setModal("");
    setEditing(undefined);
    setAccount(undefined);
    setConfirmation("");
  }
  async function save(next: Store, explicitDraft = false) {
    if (draft && !explicitDraft)
      throw Error(
        "Hai classificazioni in bozza: chiudi questa finestra e usa Salva modifiche oppure Annulla bozza prima di altre operazioni.",
      );
    if (busy.current) throw Error("Attendi il salvataggio in corso.");
    if (!isStore(next))
      throw Error("Dati non validi. Nessuna modifica salvata.");
    if (locked) throw Error("Ricarica prima i dati online.");
    busy.current = true;
    setStatus("saving");
    setError("");
    const ticket = generation.current;
    try {
      await cloudSave(next);
      if (mounted.current && ticket === generation.current) {
        setStore(next);
        setDraft(undefined);
        setStatus("saved");
      }
    } catch (e) {
      if (ticket === generation.current) {
        setStatus("error");
        setError((e as Error).message);
      }
      throw e;
    } finally {
      busy.current = false;
    }
  }
  function update(next: Store) {
    if (locked || busy.current)
      throw Error("Attendi o rileggi i dati online prima di modificare.");
    setDraft(
      JSON.stringify(next) === JSON.stringify(savedStore) ? undefined : next,
    );
  }
  async function reload() {
    if (busy.current) return;
    if (
      draft &&
      !window.confirm(
        "Rileggere i dati online e scartare le classificazioni non salvate?",
      )
    )
      return;
    setStatus("saving");
    setError("");
    busy.current = true;
    try {
      const loaded = await cloudRead();
      if (!loaded) throw Error("Archivio non trovato. Esci e accedi di nuovo.");
      cloudUseLoaded();
      setStore(upgradeCategoryCatalog(loaded));
      setDraft(undefined);
      setStatus("saved");
      setNotice("Dati riletti dal server.");
    } catch (e) {
      setStatus("error");
      setError((e as Error).message);
    } finally {
      busy.current = false;
    }
  }
  async function commit(next: Store) {
    await save(next);
    close();
    setNotice("Modifica salvata online.");
  }
  // Bulk apply persists only the selected rows; unrelated inline drafts stay unsaved.
  async function applySelected(next: Store, ids: string[]) {
    const chosen = new Set(ids),
      pending = draft;
    const rows = new Map(next.movements.map((m) => [m.id, m]));
    const persisted = {
      ...savedStore,
      movements: savedStore.movements.map((m) =>
        chosen.has(m.id) ? rows.get(m.id) || m : m,
      ),
    };
    await save(persisted, true);
    if (pending) {
      const remaining = {
        ...persisted,
        movements: pending.movements.map((m) =>
          chosen.has(m.id) ? rows.get(m.id) || m : m,
        ),
      };
      if (JSON.stringify(remaining) !== JSON.stringify(persisted))
        setDraft(remaining);
    }
    setNotice("Modifiche ai selezionati salvate online.");
  }
  function logout() {
    if (
      draft &&
      !window.confirm("Uscire e scartare le classificazioni non salvate?")
    )
      return;
    setDraft(undefined);
    generation.current++;
    cloudLogout();
    setStore(emptyBilancio());
    setMode("welcome");
    setStatus("saved");
    setError("");
    close();
  }
  async function reset() {
    if (draft) {
      setError("Salva o annulla prima la bozza.");
      return;
    }
    if (confirmation !== "ELIMINA" || busy.current) return;
    busy.current = true;
    setStatus("saving");
    setError("");
    try {
      const next = emptyBilancio();
      await cloudSave(next);
      const check = await cloudRead();
      if (
        !check ||
        check.bilancioVersion !== 1 ||
        check.assets.length ||
        check.movements.length ||
        check.imports.length ||
        check.rules?.length ||
        check.customCategories?.length
      )
        throw Error("Pulizia non verificata. Rileggi i dati online.");
      cloudUseLoaded();
      setStore(check);
      setStatus("saved");
      close();
      setNotice(
        "Dati finanziari eliminati. Il tuo account di accesso è stato conservato.",
      );
    } catch (e) {
      setStatus("error");
      setError((e as Error).message);
    } finally {
      busy.current = false;
    }
  }
  function openMovement() {
    if (draft) {
      setNotice("Salva o annulla la bozza prima di modificare altri dati.");
      return;
    }
    setEditing(undefined);
    setModal("movement");
  }
  if (restoringAccess)
    return (
      <main className="bb-welcome">
        <h1>Bentornato</h1>
        <p role="status">Sto aprendo il tuo bilancio…</p>
      </main>
    );
  const catalog = [
    ...new Set([
      ...movementCatalog(store.movements, store.customCategories),
      ...(store.customCategories || []).map((c) => canonicalCategory(c)),
    ]),
  ].sort((a, b) =>
    categoryTitle(categorySettings(store), a).localeCompare(
      categoryTitle(categorySettings(store), b),
      "it",
    ),
  );
  return (
    <CategoryPresentationContext.Provider value={categorySettings(store)}>
      <header className="bb-header">
        <div className="bb-header-inner">
          <button className="bb-brand" onClick={() => setPage("Dashboard")}>
            <img
              className="bb-logo"
              src={`${import.meta.env.BASE_URL}icon.svg`}
              width="36"
              height="36"
              alt=""
            />
            <span>
              bau<strong>Bilancio</strong>
            </span>
          </button>
          <div className="bb-header-actions">
            {mode !== "welcome" && mode !== "auth" && (
              <>
                <span className="bb-save-state" role="status">
                  {personal
                    ? status === "saved"
                      ? draft
                        ? "Modifiche da salvare"
                        : "Salvato online"
                      : status === "saving"
                        ? "Salvataggio…"
                        : "Non salvato"
                    : ""}
                </span>
                <button
                  className="icon-btn"
                  aria-label={hidden ? "Mostra importi" : "Nascondi importi"}
                  onClick={() => setHidden(!hidden)}
                >
                  {hidden ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
                <button
                  className="icon-btn"
                  aria-label="Profilo e impostazioni"
                  onClick={() => setModal("profile")}
                >
                  <Settings2 size={19} />
                </button>
              </>
            )}
            <button
              className="icon-btn"
              aria-label={
                theme === "light" ? "Attiva AMOLED" : "Attiva tema chiaro"
              }
              onClick={() => setTheme(theme === "light" ? "amoled" : "light")}
            >
              {theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
            </button>
          </div>
        </div>
      </header>
      {mode === "welcome" || mode === "auth" ? (
        <main className="bb-welcome">
          {accessError && (
            <>
              <p role="alert">{accessError}</p>
              <button
                className="secondary"
                onClick={() => {
                  setRestoringAccess(true);
                  cloudRestore()
                    .then((s) => {
                      if (s) {
                        setStore(upgradeCategoryCatalog(s));
                        setMode("personal");
                        setAccessError("");
                      }
                    })
                    .catch(() =>
                      setAccessError(
                        "Accesso non disponibile. Riprova oppure accedi di nuovo.",
                      ),
                    )
                    .finally(() => setRestoringAccess(false));
                }}
              >
                Riprova
              </button>
            </>
          )}
          <span className="eyebrow">IL TUO BILANCIO, SENZA RUMORE</span>
          <h1>
            Ogni movimento.
            <br />
            Tutto più chiaro.
          </h1>
          <p>
            Conti, entrate e uscite. Importa l’Excel Fideuram, aggiungi
            operazioni e scopri dove vanno i tuoi soldi.
          </p>
          {mode === "welcome" ? (
            <div className="bb-welcome-actions">
              <button className="primary" onClick={() => setMode("auth")}>
                Accedi o crea account
              </button>
              <small>
                Il tuo spazio privato · nessun collegamento bancario
              </small>
            </div>
          ) : (
            <AuthGate
              initialNotice={authReturn}
              onCancel={() => setMode("welcome")}
              onReady={(s) => {
                setStore(upgradeCategoryCatalog(s));
                setMode("personal");
                setStatus("saved");
              }}
            />
          )}
        </main>
      ) : (
        <>
          {!legacy && (
            <nav className="bb-nav" aria-label="Navigazione principale">
              {nav.map(({ name, icon: I }) => (
                <button
                  key={name}
                  className={name === page ? "active" : ""}
                  onClick={() => setPage(name)}
                >
                  <I size={18} />
                  <span>{name}</span>
                </button>
              ))}
            </nav>
          )}
          <main className="bb-main" data-page={page}>
            {legacy ? (
              <section className="card content-card bb-legacy">
                <h1>Da bauPatrimonio a bauBilancio</h1>
                <p>
                  Il vecchio archivio è ancora presente. Non è stato cancellato
                  o migrato automaticamente. Per ripartire, elimina
                  esplicitamente i dati finanziari di questo account: saldi,
                  beni, investimenti, valutazioni, movimenti e importazioni.
                </p>
                <p>
                  Il tuo account email/password resterà attivo. Non tocchiamo
                  altri account, progetti, BauSplit, FAW o pianonutrizionale.
                  L’operazione non è annullabile; eventuali copie già esportate
                  sono indipendenti.
                </p>
                <button
                  className="destructive"
                  disabled={locked}
                  onClick={() => setModal("reset")}
                >
                  Svuota vecchio archivio finanziario
                </button>
                <button
                  className="secondary"
                  disabled={status === "saving"}
                  onClick={logout}
                >
                  Esci senza modificare dati
                </button>
              </section>
            ) : (
              <>
                <div className="bb-page-heading">
                  <div>
                    <div className="eyebrow">
                      {page === "Dashboard"
                        ? "IL TUO MESE, IN CHIARO"
                        : page === "Movimenti"
                          ? "IL TUO REGISTRO QUOTIDIANO"
                          : page === "Insights"
                            ? "IL TUO BILANCIO, APPROFONDITO"
                            : "UNA STRUTTURA SEMPLICE"}
                    </div>
                    <h1>
                      {page === "Dashboard"
                        ? "Il tuo bilancio, in chiaro."
                        : page === "Movimenti"
                          ? "I tuoi movimenti"
                          : page === "Insights"
                            ? "Insights"
                            : "Conti e categorie"}
                    </h1>
                    {page !== "Dashboard" && (
                      <p>
                        {page === "Movimenti"
                          ? "Cerca, correggi e importa le operazioni."
                          : page === "Insights"
                            ? "Esplora tendenze, categorie e operazioni da controllare."
                            : "Saldi iniziali, categorie e regole sotto il tuo controllo."}
                      </p>
                    )}
                  </div>
                  {(page === "Dashboard" || page === "Movimenti") && (
                    <button
                      className="primary"
                      disabled={locked || !store.assets.length}
                      onClick={openMovement}
                    >
                      <Plus size={18} />
                      <span>Nuovo movimento</span>
                    </button>
                  )}
                </div>
                {!store.assets.length && (
                  <section className="card content-card">
                    <h2>Inizia dal tuo primo conto</h2>
                    <p>
                      Aggiungi un conto e, se lo conosci, il suo saldo iniziale.
                      Poi importa Excel o registra un movimento.
                    </p>
                    <button
                      className="primary"
                      disabled={locked}
                      onClick={() => setModal("account")}
                    >
                      Aggiungi il primo conto
                    </button>
                  </section>
                )}
                <fieldset className="online-workspace" disabled={locked}>
                  {(page === "Dashboard" ||
                    page === "Movimenti" ||
                    page === "Insights") && (
                    <Movements
                      key={page}
                      store={store}
                      filterStore={savedStore}
                      hidden={hidden}
                      onSave={update}
                      onApply={applySelected}
                      applyingDisabled={locked}
                      onImport={() =>
                        draft
                          ? setNotice(
                              "Salva o annulla la bozza prima di importare.",
                            )
                          : setModal("import")
                      }
                      onEdit={(m) => {
                        if (draft) {
                          setNotice(
                            "Salva o annulla la bozza prima di aprire il movimento.",
                          );
                          return;
                        }
                        setEditing(m);
                        setModal("movement");
                      }}
                      view={
                        page === "Dashboard"
                          ? "insights"
                          : page === "Insights"
                            ? "analytics"
                            : "register"
                      }
                      catalog={catalog}
                    />
                  )}
                  {page === "Conti e categorie" && (
                    <>
                      <section className="card content-card">
                        <div className="section-heading">
                          <div>
                            <h2>I tuoi conti</h2>
                            <p>
                              Il saldo iniziale è quello di fine giornata. Si
                              sommano soltanto i movimenti con data successiva;
                              nessuna riconciliazione bancaria automatica.
                            </p>
                          </div>
                          <button
                            className="secondary"
                            onClick={() => {
                              setAccount(undefined);
                              setModal("account");
                            }}
                          >
                            <Plus size={16} />
                            Aggiungi conto
                          </button>
                        </div>
                        <div className="bb-accounts">
                          {store.assets.map((a) => (
                            <article key={a.id}>
                              <div>
                                <strong>{a.name}</strong>
                                <small>
                                  {a.institution || "Conto manuale"} ·{" "}
                                  {a.details.currency || "EUR"}
                                </small>
                              </div>
                              <div>
                                <strong>
                                  {fmt(
                                    accountBalance(store, a),
                                    a.details.currency,
                                  )}
                                </strong>
                                <small>
                                  {a.details.openingDate
                                    ? `Saldo calcolato · iniziale al ${displayDate(a.details.openingDate)}`
                                    : "Saldo iniziale non inserito"}
                                </small>
                              </div>
                              <button
                                className="secondary"
                                onClick={() => {
                                  setAccount(a);
                                  setModal("account");
                                }}
                              >
                                Modifica conto
                              </button>
                            </article>
                          ))}
                        </div>
                        {!store.assets.length && (
                          <p className="bb-empty">
                            Aggiungi Fideuram, Trade Republic o un altro conto.
                            Nessuna connessione alla banca.
                          </p>
                        )}
                        <button
                          className="secondary"
                          disabled={store.assets.length < 2}
                          onClick={() => setModal("transfer")}
                        >
                          Trasferimento tra due conti
                        </button>
                      </section>
                      <section className="card content-card">
                        <h2>Categorie</h2>
                        <p>
                          Le etichette esistenti restano disponibili. Le
                          categorie aiutano a leggere i dati, non cambiano il
                          segno o il saldo delle operazioni.
                        </p>
                        <CategoryOverview
                          store={store}
                          catalog={catalog}
                          onSave={commit}
                        />
                        <details>
                          <summary>Quale categoria scegliere?</summary>
                          <dl className="category-help">
                            {categoryHelp.map(([name, help]) => (
                              <div key={name}>
                                <dt>
                                  {categoryTitle(categorySettings(store), name)}
                                </dt>
                                <dd>
                                  {store.categoryPresentation?.[name]
                                    ?.description ?? help}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                        <CategoryConsolidation
                          store={store}
                          catalog={catalog}
                          onSave={save}
                          hidden={hidden}
                        />
                        <CategoryForm
                          existing={[
                            ...catalog,
                            ...catalog.map((c) =>
                              categoryTitle(categorySettings(store), c),
                            ),
                          ]}
                          onSave={async (c) =>
                            commit({
                              ...store,
                              customCategories: [
                                ...(store.customCategories || []).map((c) =>
                                  canonicalCategory(c),
                                ),
                                c,
                              ],
                            })
                          }
                        />
                      </section>
                      <RuleManager
                        store={store}
                        catalog={catalog}
                        onSave={save}
                        hidden={hidden}
                      />
                    </>
                  )}
                </fieldset>
              </>
            )}
            <div
              className="workspace-floating-actions"
              id="workspace-floating-actions"
            >
              {notice && (
                <Toast
                  key={notice}
                  message={notice}
                  onClose={() => setNotice("")}
                />
              )}
              {error && !modal && (
                <div role="alert" className="bb-error">
                  <p>{error}</p>
                  <button
                    className="secondary"
                    disabled={status === "saving"}
                    onClick={reload}
                  >
                    Ricarica dati online
                  </button>
                </div>
              )}

              {draft && (
                <aside
                  className="draft-save-bar"
                  aria-label="Classificazioni da salvare"
                >
                  <div>
                    <strong>{pendingCount} movimenti modificati</strong>
                    <small>Bozza in memoria · non ancora online</small>
                  </div>
                  <button
                    className="secondary"
                    disabled={status === "saving"}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Scartare tutte le classificazioni in bozza?",
                        )
                      ) {
                        setDraft(undefined);
                        setNotice("Bozza annullata.");
                      }
                    }}
                  >
                    Annulla bozza
                  </button>
                  <button
                    className="primary"
                    disabled={status !== "saved"}
                    onClick={() =>
                      void save(draft, true)
                        .then(() =>
                          setNotice("Classificazioni salvate online."),
                        )
                        .catch(() => {})
                    }
                  >
                    {status === "saving" ? "Salvataggio…" : "Salva modifiche"}
                  </button>
                </aside>
              )}
            </div>
            <footer className="bb-footer">
              <span>bauBilancio · meno rumore, più chiarezza.</span>
              <a
                href={import.meta.env.BASE_URL + "GUIDA.html"}
                target="_blank"
                rel="noreferrer"
              >
                Guida e privacy ↗
              </a>
            </footer>
          </main>
        </>
      )}
      {modal && (
        <Dialog
          title={
            modal === "movement"
              ? editing
                ? "Modifica movimento"
                : "Nuovo movimento"
              : modal === "account"
                ? "Conto e saldo iniziale"
                : modal === "import"
                  ? "Importa Excel Fideuram"
                  : modal === "reset"
                    ? "Elimina dati finanziari"
                    : modal === "transfer"
                      ? "Trasferimento interno"
                      : "Profilo e impostazioni"
          }
          onClose={status === "saving" ? undefined : close}
        >
          {error && (
            <div role="alert" className="bb-error">
              <p>{error}</p>
              <button
                className="secondary"
                disabled={status === "saving"}
                onClick={async () => {
                  await reload();
                  close();
                }}
              >
                Ricarica dati online e chiudi
              </button>
            </div>
          )}
          {modal === "movement" && (
            <MovementForm
              store={store}
              initial={editing}
              catalog={catalog}
              onSave={commit}
            />
          )}
          {modal === "account" && (
            <AccountForm initial={account} store={store} onSave={commit} />
          )}
          {modal === "transfer" && (
            <TransferEditor store={store} onSave={commit} />
          )}
          {modal === "import" && (
            <FideuramImporter store={store} onClose={close} onSave={commit} />
          )}
          {modal === "reset" && (
            <>
              <p>
                Questa operazione elimina i dati finanziari dell’account con cui
                hai effettuato l’accesso, mantenendo l’account e la password.
                Gli altri account non cambiano. Non è possibile annullare.
              </p>
              <p>
                Prima di confermare controlliamo che l’archivio sia vuoto. Le
                copie già esportate e le eventuali copie di sicurezza del
                servizio non vengono eliminate.
              </p>
              <label>
                Scrivi ELIMINA
                <input
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  autoComplete="off"
                />
              </label>
              <button
                className="destructive"
                disabled={confirmation !== "ELIMINA" || status !== "saved"}
                onClick={reset}
              >
                Elimina dati finanziari e verifica
              </button>
            </>
          )}
          {modal === "profile" && (
            <>
              <p>
                {personal
                  ? "Accesso con email e password. I dati finanziari non vengono conservati nel browser."
                  : "Demo in memoria. Chiudendo o ricaricando la pagina le modifiche dimostrative si perdono."}
              </p>
              {personal && (
                <button
                  className="secondary"
                  disabled={status === "saving"}
                  onClick={() => {
                    void reload();
                    close();
                  }}
                >
                  Aggiorna dati online
                </button>
              )}
              <div className="form-actions">
                <button
                  className="secondary"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(store, null, 2)], {
                        type: "application/json",
                      }),
                      url = URL.createObjectURL(blob),
                      a = document.createElement("a");
                    a.href = url;
                    a.download = "bauBilancio-" + today() + ".json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  Esporta archivio JSON
                </button>
                <button
                  className="secondary"
                  disabled={status === "saving"}
                  onClick={logout}
                >
                  <LogOut size={16} />
                  Esci
                </button>
              </div>
              {personal && !legacy && (
                <button
                  className="destructive bb-reset"
                  disabled={locked}
                  onClick={() => {
                    setConfirmation("");
                    setModal("reset");
                  }}
                >
                  Elimina dati finanziari
                </button>
              )}
              <p className="field-note">
                Account di accesso conservato. Nessun tracciamento o connessione
                bancaria. Il gestore del servizio ha accesso amministrativo ai
                dati; non è cifratura end-to-end.
              </p>
            </>
          )}
        </Dialog>
      )}
    </CategoryPresentationContext.Provider>
  );
}
function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null,
      old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current?.();
      }
      if (e.key === "Tab") {
        const nodes = [
          ...ref.current!.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]',
          ),
        ].filter((n) => n.getClientRects().length);
        const first = nodes[0],
          last = nodes.at(-1);
        if (!first) {
          e.preventDefault();
          return;
        }
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = old;
      previous?.focus();
    };
  }, []);
  return (
    <div className="bb-overlay">
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bb-dialog"
      >
        <header>
          <h2>{title}</h2>
          <button
            className="icon-btn"
            aria-label="Chiudi"
            disabled={!onClose}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className="bb-dialog-body">{children}</div>
      </div>
    </div>
  );
}
function Editor({
  children,
  onSubmit,
}: {
  children: ReactNode;
  onSubmit: (data: FormData) => Promise<void>;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        try {
          await onSubmit(data);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <fieldset disabled={busy} className="online-workspace editor-fields">
        {children}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" type="submit">
          {busy ? "Salvataggio…" : "Salva"}
        </button>
      </fieldset>
    </form>
  );
}
const text = (f: FormData, k: string) => String(f.get(k) || "").trim();
function AccountForm({
  store,
  initial,
  onSave,
}: {
  store: Store;
  initial?: Asset;
  onSave: (s: Store) => Promise<void>;
}) {
  return (
    <Editor
      onSubmit={async (f) => {
        const a = newAccount(
          text(f, "name"),
          text(f, "institution"),
          text(f, "currency"),
          text(f, "opening"),
          text(f, "date"),
        );
        if (
          store.assets.some(
            (x) =>
              x.id !== initial?.id &&
              x.name.toLowerCase() === a.name.toLowerCase(),
          )
        )
          throw Error("Esiste già un conto con questo nome.");
        if (
          initial &&
          a.details.currency !== initial.details.currency &&
          store.movements.some((m) => m.assetId === initial.id)
        )
          throw Error(
            "Non puoi cambiare valuta a un conto con movimenti. Crea un altro conto.",
          );
        const next = structuredClone(store);
        if (initial)
          next.assets = next.assets.map((x) =>
            x.id === initial.id ? { ...a, id: initial.id } : x,
          );
        else next.assets.push(a);
        await onSave(next);
      }}
    >
      <label>
        Nome conto
        <input
          name="name"
          maxLength={100}
          required
          defaultValue={initial?.name}
          placeholder="Es. Fideuram"
        />
      </label>
      <label>
        Istituto
        <input
          name="institution"
          maxLength={100}
          defaultValue={initial?.institution}
        />
      </label>
      <label>
        Valuta
        <select
          name="currency"
          defaultValue={initial?.details.currency || "EUR"}
        >
          {["EUR", "USD", "GBP", "CHF", "JPY", "CAD"].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label>
        Saldo iniziale (facoltativo)
        <input
          name="opening"
          inputMode="decimal"
          defaultValue={initial?.details.openingAmount}
        />
      </label>
      <label>
        Data del saldo iniziale
        <DateInput
          name="date"
          max={today()}
          defaultValue={initial?.details.openingDate || today()}
        />
      </label>
      <p className="field-note">
        Saldo a fine giornata: i movimenti di quella data sono già compresi. Si
        aggiungono solo quelli dal giorno successivo. Modificare questo saldo
        ricalcola il saldo attuale, senza cambiare i movimenti.
      </p>
    </Editor>
  );
}
function MovementForm({
  store,
  initial,
  catalog,
  onSave,
}: {
  store: Store;
  initial?: Movement;
  catalog: string[];
  onSave: (s: Store) => Promise<void>;
}) {
  const [draftAmount, setDraftAmount] = useState(initial?.amount || ""),
    [draftKind, setDraftKind] = useState(
      initial ? directionOf(initial) : "expense",
    );
  const [kindChosen, setKindChosen] = useState(!!initial);
  const [categoryChosen, setCategoryChosen] = useState(!!initial);
  let signNote = "";
  try {
    signNote = signExplanation(draftKind, amount(draftAmount));
  } catch {}
  return (
    <Editor
      onSubmit={async (f) => {
        const a = store.assets.find((a) => a.id === text(f, "account"));
        if (!a || !validDate(text(f, "date")))
          throw Error("Conto o data non validi.");
        if (initial?.transferId)
          throw Error(
            "Per un trasferimento collegato elimina entrambe le righe e ricrealo, per mantenerle coerenti.",
          );
        const value = amount(text(f, "amount"));
        if (new Decimal(value).isZero())
          throw Error("Inserisci un importo diverso da zero.");
        let m: Movement = {
          ...initial,
          id: initial?.id || uid(),
          assetId: a.id,
          date: text(f, "date"),
          amount: value,
          currency: a.details.currency || "EUR",
          description: text(f, "description"),
          category: text(f, "category") || "Da categorizzare",
          movementKind: text(f, "kind") as Movement["movementKind"],
          categoryOrigin: "manual",
          classificationUpdatedAt: new Date().toISOString(),
          manualEdited: !!initial?.importId,
        };
        if (!categoryAllowed(m.category || "", directionOf(m)))
          m.category = "Da categorizzare";
        if (!m.description || m.description.length > 1500)
          throw Error("Descrizione obbligatoria, massimo 1500 caratteri.");
        if (!initial && text(f, "automatic") === "on") {
          const suggested = classify(store, m);
          m = {
            ...m,
            ...suggested,
            ...(kindChosen ? { movementKind: m.movementKind } : {}),
            ...(categoryChosen ? { category: m.category } : {}),
            ...(kindChosen || categoryChosen
              ? { categoryOrigin: "manual" as const }
              : {}),
          };
        }
        if (!categoryAllowed(m.category || "", directionOf(m)))
          m.category = "Da categorizzare";
        const next = structuredClone(store);
        if (initial)
          next.movements = next.movements.map((x) =>
            x.id === initial.id ? m : x,
          );
        else next.movements.push(m);
        await onSave(next);
      }}
    >
      <label>
        Conto
        <select name="account" defaultValue={initial?.assetId} required>
          {store.assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {a.details.currency}
            </option>
          ))}
        </select>
      </label>
      <label>
        Data
        <DateInput
          name="date"
          required
          max={today()}
          defaultValue={initial?.date || today()}
        />
      </label>
      <label>
        Importo con segno
        <input
          name="amount"
          inputMode="decimal"
          required
          value={draftAmount}
          onChange={(e) => {
            setDraftAmount(e.target.value);
            try {
              const n = new Decimal(amount(e.target.value));
              if (!kindChosen) setDraftKind(n.lt(0) ? "expense" : "income");
            } catch {}
          }}
          placeholder="-45,50 per una uscita; 100 per un’entrata"
        />
      </label>
      <label>
        Descrizione
        <textarea
          name="description"
          required
          maxLength={1500}
          defaultValue={initial?.description}
        />
      </label>
      <label>
        Tipo
        <select
          name="kind"
          value={draftKind}
          onChange={(e) => {
            setKindChosen(true);
            setCategoryChosen(false);
            setDraftKind(e.target.value as typeof draftKind);
          }}
        >
          {Object.entries(selectableMovementKinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {signNote && (
        <p role="status" className="sign-note">
          {signNote}
        </p>
      )}
      <label>
        Categoria
        <select
          name="category"
          key={draftKind}
          onChange={() => setCategoryChosen(true)}
          defaultValue={
            initial && categoryAllowed(categoryOf(initial), draftKind)
              ? categoryOf(initial)
              : "Da categorizzare"
          }
        >
          {catalog
            .filter((c) => categoryAllowed(c, draftKind))
            .map((c) => (
              <option key={c} value={c} disabled={c === "Da categorizzare"}>
                {categoryTitle(categorySettings(store), c)}
              </option>
            ))}
        </select>
      </label>
      {!initial && (
        <label className="check-label">
          <input type="checkbox" name="automatic" defaultChecked />
          <span>
            Suggerisci tipo e categoria dalle regole e dalle mie correzioni
          </span>
        </label>
      )}
      <p className="field-note">
        Il segno determina l’effetto sul saldo. Tipo e categoria determinano gli
        insight. Per un rimborso puoi usare un importo positivo e tipo Uscita:
        riduce le uscite nette.
      </p>
      {initial?.transferId && (
        <p role="alert">
          Trasferimento collegato: usa Elimina trasferimento per rimuovere la
          coppia e ricrearlo correttamente.
        </p>
      )}
      <div className="form-actions">
        {initial && (
          <button
            type="button"
            className="destructive"
            onClick={async () => {
              if (
                !window.confirm(
                  initial.transferId
                    ? "Eliminare entrambe le righe del trasferimento?"
                    : "Eliminare questo movimento?",
                )
              )
                return;
              const next = structuredClone(store);
              next.movements = next.movements.filter((m) =>
                initial.transferId
                  ? m.transferId !== initial.transferId
                  : m.id !== initial.id,
              );
              try {
                await onSave(next);
              } catch {
                /* parent shows cloud error */
              }
            }}
          >
            {initial.transferId ? "Elimina trasferimento" : "Elimina movimento"}
          </button>
        )}
      </div>
    </Editor>
  );
}
function TransferEditor({
  store,
  onSave,
}: {
  store: Store;
  onSave: (s: Store) => Promise<void>;
}) {
  return (
    <Editor
      onSubmit={async (f) =>
        onSave(
          internalTransfer(
            store,
            text(f, "from"),
            text(f, "to"),
            text(f, "amount"),
            text(f, "date"),
          ),
        )
      }
    >
      <p>
        Due righe collegate, una uscita e una entrata, escluse dagli insight di
        uscita. Non usare questa funzione se entrambe le operazioni sono già
        importate: classificale come Trasferimento.
      </p>
      {["from", "to"].map((k, i) => (
        <label key={k}>
          {i ? "Conto di arrivo" : "Conto di partenza"}
          <select name={k} defaultValue={store.assets[i]?.id}>
            {store.assets.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      ))}
      <label>
        Importo positivo
        <input name="amount" inputMode="decimal" required />
      </label>
      <label>
        Data
        <DateInput name="date" defaultValue={today()} max={today()} required />
      </label>
    </Editor>
  );
}
function CategoryForm({
  existing,
  onSave,
}: {
  existing: string[];
  onSave: (name: string) => Promise<void>;
}) {
  return (
    <Editor
      onSubmit={async (f) => {
        const name = text(f, "category");
        if (
          !name ||
          name.length > 100 ||
          existing.some((c) => c.toLowerCase() === name.toLowerCase())
        )
          throw Error("Nome obbligatorio, unico, massimo 100 caratteri.");
        await onSave(name);
      }}
    >
      <label>
        Nuova categoria
        <input name="category" required maxLength={100} />
      </label>
    </Editor>
  );
}
function RuleManager({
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
  const [preview, setPreview] = useState<Store>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [ruleKind, setRuleKind] = useState(""),
    [ruleCategory, setRuleCategory] = useState("");
  const [query, setQuery] = useState(""),
    [scope, setScope] = useState(""),
    [editing, setEditing] = useState<NonNullable<Store["rules"]>[number]>(),
    [removeId, setRemoveId] = useState("");
  useEffect(() => {
    setPreview(undefined);
    setRemoveId("");
  }, [store]);
  const rules = store.rules || [];
  const visible = rules.filter(
    (r) =>
      (!scope || (scope === "all" ? !r.accountId : r.accountId === scope)) &&
      normalizeText(
        `${r.contains} ${categoryTitle(categorySettings(store), canonicalCategory(r.category))} ${store.assets.find((a) => a.id === r.accountId)?.name || ""}`,
      ).includes(normalizeText(query)),
  );
  return (
    <section className="card content-card">
      <h2>Regole automatiche</h2>
      <p>
        Il testo viene cercato nella descrizione, senza distinguere accenti e
        maiuscole. Regole in contrasto lasciano la categoria da assegnare. Il
        tipo automatico segue il segno dell’importo, salvo un tipo scelto
        esplicitamente nelle regole. Le correzioni manuali restano prioritarie.
      </p>
      <div className="manager-toolbar">
        <label>
          Cerca regola
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Testo, categoria o conto"
          />
        </label>
        <label>
          Filtra ambito
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="">Tutti gli ambiti</option>
            <option value="all">Regole per tutti i conti</option>
            {store.assets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <span>
          {visible.length} di {rules.length} regole
        </span>
      </div>
      {!visible.length && (
        <p className="insight-empty">
          {rules.length
            ? "Nessuna regola corrisponde ai filtri."
            : "Nessuna regola. Aggiungi un testo riconoscibile e scegli categoria e conto."}
        </p>
      )}
      <div className="rule-manager-list">
        {visible.map((r) => (
          <div className="bb-rule" key={r.id}>
            <span>
              “{r.contains}” →{" "}
              {categoryTitle(
                categorySettings(store),
                canonicalCategory(r.category),
              )}{" "}
              ·{" "}
              {r.kind === "review"
                ? "Categoria da assegnare"
                : movementKinds[r.kind]}{" "}
              ·{" "}
              {store.assets.find((a) => a.id === r.accountId)?.name ||
                "Tutti i conti"}
            </span>
            <div className="rule-actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setEditing(r);
                  setRuleKind(r.kind);
                  setRuleCategory(r.category);
                  setPreview(undefined);
                  setError("");
                }}
              >
                Modifica regola
              </button>
              <button
                disabled={busy}
                className="secondary"
                onClick={() => {
                  setRemoveId(r.id);
                  setError("");
                }}
              >
                Rimuovi regola
              </button>
            </div>
            {removeId === r.id && (
              <div
                className="rule-removal"
                role="group"
                aria-label="Conferma rimozione regola"
              >
                <p>
                  Rimuovere questa regola? I movimenti già salvati non cambiano.
                </p>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setRemoveId("")}
                >
                  Annulla rimozione
                </button>
                <button
                  disabled={busy}
                  className="destructive"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onSave({
                        ...store,
                        rules: store.rules!.filter((x) => x.id !== r.id),
                      });
                      setPreview(undefined);
                      setRemoveId("");
                      if (editing?.id === r.id) setEditing(undefined);
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Conferma rimozione regola
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      <h3>{editing ? "Modifica regola" : "Nuova regola"}</h3>
      {editing && (
        <button
          className="secondary"
          onClick={() => {
            setEditing(undefined);
            setRuleKind("");
            setRuleCategory("");
          }}
        >
          Annulla modifica regola
        </button>
      )}
      <Editor
        key={editing?.id || `new-rule-${rules.length}`}
        onSubmit={async (f) => {
          const contains = text(f, "contains");
          if (!normalizeText(contains))
            throw Error("Inserisci un testo da riconoscere.");
          if (!editing && rules.length >= 200)
            throw Error(
              "Hai raggiunto il limite di 200 regole. Rimuovi una regola prima di aggiungerne altre.",
            );
          const accountId = text(f, "account");
          if (
            rules.some(
              (r) =>
                r.id !== editing?.id &&
                normalizeText(r.contains) === normalizeText(contains) &&
                (r.accountId || "") === accountId,
            )
          )
            throw Error(
              "Esiste già una regola con questo testo e ambito. Modifica quella esistente per evitare duplicati o conflitti.",
            );
          const rule = {
            id: editing?.id || uid(),
            contains,
            category: text(f, "category"),
            kind: text(f, "kind") as "income" | "expense" | "transfer",
            ...(accountId ? { accountId } : {}),
          };
          setBusy(true);
          setError("");
          try {
            await onSave({
              ...store,
              rules: editing
                ? rules.map((r) => (r.id === editing.id ? rule : r))
                : [...rules, rule],
            });
            setEditing(undefined);
            setRuleKind("");
            setRuleCategory("");
            setPreview(undefined);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="bb-form-grid">
          <label>
            Descrizione contiene
            <input
              name="contains"
              defaultValue={editing?.contains || ""}
              maxLength={200}
              required
            />
          </label>
          <label>
            Categoria della regola
            <select
              name="category"
              required
              value={ruleCategory}
              onChange={(e) => setRuleCategory(e.target.value)}
            >
              <option value="">Scegli categoria</option>
              {catalog
                .filter((c) => categoryAllowed(c, ruleKind))
                .map((c) => (
                  <option key={c} value={c} disabled={c === "Da categorizzare"}>
                    {categoryTitle(categorySettings(store), c)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Tipo della regola
            <select
              name="kind"
              required
              value={ruleKind}
              onChange={(e) => {
                setRuleKind(e.target.value);
                if (!categoryAllowed(ruleCategory, e.target.value))
                  setRuleCategory("");
              }}
            >
              <option value="">Scegli tipo</option>
              {Object.entries(selectableMovementKinds).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Ambito conto
            <select name="account" defaultValue={editing?.accountId || ""}>
              <option value="">Tutti i conti</option>
              {store.assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Editor>
      <div className="form-actions">
        <button
          className="secondary"
          disabled={busy}
          onClick={() => {
            const next = structuredClone(store);
            next.movements = next.movements.map((m) =>
              m.categoryOrigin === "manual" || m.transferId
                ? m
                : { ...m, ...classify(store, m) },
            );
            setPreview(next);
          }}
        >
          Anteprima applicazione allo storico
        </button>
      </div>
      {preview && (
        <div className="conflict-panel">
          <h3>Anteprima, nessuna modifica ancora salvata</h3>
          <p>
            Sono esclusi i movimenti classificati manualmente e i trasferimenti
            collegati.
          </p>
          {preview.movements
            .filter(
              (m, i) =>
                m.category !== store.movements[i].category ||
                m.movementKind !== store.movements[i].movementKind,
            )
            .map((m) => (
              <p key={m.id}>
                {displayDate(m.date)} ·{" "}
                {hidden ? "Descrizione nascosta" : m.description} →{" "}
                {categoryTitle(
                  categorySettings(store),
                  m.category || "Da categorizzare",
                )}{" "}
                · {movementKinds[kindOf(m)]}
              </p>
            ))}
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave(preview);
                setPreview(undefined);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Conferma applicazione allo storico
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
