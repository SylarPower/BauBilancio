import { it, expect, vi, afterEach } from "vitest";
import {
  cloudLogin,
  cloudOpen,
  cloudRead,
  cloudSave,
  cloudLogout,
  cloudActive,
  cloudUseLoaded,
  cloudSignUp,
  cloudResendConfirmation,
  cloudResetPassword,
  cloudRequestRecovery,
  cloudConfirmEmail,
} from "./cloud";
import { empty } from "./model";
const login = {
  idToken: "test-token",
  refreshToken: "test-refresh",
  localId: "test-uid",
  expiresIn: "3600",
};
const user = { users: [{ emailVerified: true, localId: "test-uid" }] };
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });
const saved = (revision = 1) => ({
  fields: {
    payload: { stringValue: JSON.stringify(empty()) },
    revision: { integerValue: String(revision) },
  },
  updateTime: "rev-" + revision,
});
const commit = (r = 1) => ({ writeResults: [{ updateTime: "rev-" + r }] });
function mock(...responses: Response[]) {
  const f = vi.fn();
  for (const r of responses) f.mockResolvedValueOnce(r);
  vi.stubGlobal("fetch", f);
  return f;
}
afterEach(() => {
  cloudLogout();
  vi.unstubAllGlobals();
});
it("accesso verificato legge solo documento UID e non scrive se esiste", async () => {
  const f = mock(json(login), json(user), json(saved()));
  expect(await cloudOpen(" a@b.test ", "test-password")).toEqual(empty());
  expect(cloudActive()).toBe(true);
  expect(f.mock.calls[2][0]).toContain("/vaults/test-uid");
  expect(JSON.parse(f.mock.calls[0][1].body).email).toBe("a@b.test");
  expect(f.mock.calls.every((x) => x[1].cache === "no-store")).toBe(true);
});
it("email non verificata non legge Firestore", async () => {
  const f = mock(
    json(login),
    json({ users: [{ localId: "test-uid", emailVerified: false }] }),
  );
  await expect(cloudOpen("a", "b")).rejects.toThrow("non ancora confermato");
  expect(f).toHaveBeenCalledTimes(2);
  expect(cloudActive()).toBe(false);
});
it("primo accesso crea vuoto con precondizione exists false", async () => {
  const f = mock(json(login), json(user), json({}, 404), json(commit()));
  expect((await cloudOpen("a", "b")).assets).toEqual([]);
  const write = JSON.parse(f.mock.calls[3][1].body).writes[0];
  expect(write.currentDocument).toEqual({ exists: false });
  expect(write.update.fields.revision.integerValue).toBe("1");
});
it("coda salva con updateTime atomico e revisioni crescenti", async () => {
  const f = mock(
    json(login),
    json(user),
    json(saved(5)),
    json(commit(6)),
    json(commit(7)),
  );
  await cloudOpen("a", "b");
  await Promise.all([
    cloudSave({ ...empty(), customCategories: ["Uno"] }),
    cloudSave({ ...empty(), customCategories: ["Due"] }),
  ]);
  const a = JSON.parse(f.mock.calls[3][1].body).writes[0],
    b = JSON.parse(f.mock.calls[4][1].body).writes[0];
  expect(a.currentDocument).toEqual({ updateTime: "rev-5" });
  expect(b.currentDocument).toEqual({ updateTime: "rev-6" });
  expect(b.update.fields.revision.integerValue).toBe("7");
});
it("conflitto blocca scritture successive", async () => {
  const f = mock(
    json(login),
    json(user),
    json(saved()),
    json({ error: { status: "FAILED_PRECONDITION" } }, 409),
  );
  await cloudOpen("a", "b");
  await expect(
    cloudSave({ ...empty(), customCategories: ["Test"] }),
  ).rejects.toThrow("Conflitto");
  await expect(
    cloudSave({ ...empty(), customCategories: ["Test"] }),
  ).rejects.toThrow("interrotto");
  expect(f).toHaveBeenCalledTimes(4);
  expect(cloudActive()).toBe(false);
});
it("permission denied non crea archivio sostitutivo", async () => {
  const f = mock(
    json(login),
    json(user),
    json({ error: { status: "PERMISSION_DENIED" } }, 403),
  );
  await expect(cloudOpen("a", "b")).rejects.toThrow("non consentito");
  expect(f).toHaveBeenCalledTimes(3);
  expect(cloudActive()).toBe(false);
});
it("documento corrotto non apre sessione pronta", async () => {
  mock(
    json(login),
    json(user),
    json({ fields: { payload: { stringValue: "{}" } } }),
  );
  await expect(cloudOpen("a", "b")).rejects.toThrow("leggere i dati");
  expect(cloudActive()).toBe(false);
});
it("logout durante login ignora risposta tardiva", async () => {
  let resolve!: (r: Response) => void;
  const f = vi
    .fn()
    .mockImplementationOnce(() => new Promise<Response>((r) => (resolve = r)))
    .mockResolvedValueOnce(json(user));
  vi.stubGlobal("fetch", f);
  const pending = cloudLogin("a", "b");
  cloudLogout();
  resolve(json(login));
  await expect(pending).rejects.toThrow("annullato");
  expect(cloudActive()).toBe(false);
});
it("nessun salvataggio senza accesso", async () => {
  await expect(cloudSave(empty())).rejects.toThrow("Accesso richiesto");
});
it("rinnovo token solo in memoria", async () => {
  const f = mock(
    json({ ...login, expiresIn: "0" }),
    json(user),
    json({
      id_token: "new-token",
      refresh_token: "new-refresh",
      expires_in: "3600",
    }),
    json(saved()),
  );
  await cloudLogin("a", "b");
  await cloudRead();
  cloudUseLoaded();
  expect(f.mock.calls[2][0]).toContain("securetoken.googleapis.com");
  expect(f.mock.calls[3][1].headers.Authorization).toBe("Bearer new-token");
});
it("signup invia conferma Firebase e non apre archivio", async () => {
  const f = mock(json(login), json({}));
  await cloudSignUp("new@test.it", "test-password");
  expect(f.mock.calls[0][0]).toContain("accounts:signUp");
  expect(JSON.parse(f.mock.calls[1][1].body)).toMatchObject({
    requestType: "VERIFY_EMAIL",
    idToken: "test-token",
  });
  expect(cloudActive()).toBe(false);
});
it("fallimento email dopo signup non dichiara inviata", async () => {
  mock(json(login), json({ error: { message: "QUOTA_EXCEEDED" } }, 429));
  await expect(cloudSignUp("a", "test-password")).rejects.toThrow(
    "Account creato, ma invio email",
  );
  expect(cloudActive()).toBe(false);
});
it("password debole non viene inviata", async () => {
  const f = mock();
  await expect(cloudSignUp("a", "short")).rejects.toThrow("10");
  expect(f).not.toHaveBeenCalled();
});
it("reinvio richiede credenziali ma non crea sessione vault", async () => {
  const f = mock(json(login), json({}));
  await cloudResendConfirmation("a", "test-password");
  expect(f.mock.calls[0][0]).toContain("signInWithPassword");
  expect(cloudActive()).toBe(false);
});
it("recupero invia reset Firebase senza password o accesso vault", async () => {
  const f = mock(json({}));
  await cloudRequestRecovery(" a@b.it ");
  expect(JSON.parse(f.mock.calls[0][1].body)).toMatchObject({
    requestType: "PASSWORD_RESET",
    email: "a@b.it",
  });
});
it("cambio password usa codice monouso, mai bearer vault", async () => {
  const f = mock(json({}));
  await cloudResetPassword("test-code", "test-password");
  expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({
    oobCode: "test-code",
    newPassword: "test-password",
  });
  expect(f).toHaveBeenCalledTimes(1);
  expect(cloudActive()).toBe(false);
});
it("codice scaduto non è successo", async () => {
  mock(json({ error: { message: "EXPIRED_OOB_CODE" } }, 400));
  await expect(
    cloudResetPassword("test-code", "test-password"),
  ).rejects.toThrow("scaduto");
});
it("conferma email non apre vault", async () => {
  const f = mock(json({}));
  await cloudConfirmEmail("test-code");
  expect(f.mock.calls[0][0]).toContain("accounts:update");
  expect(cloudActive()).toBe(false);
});
it("credenziali errate e quota hanno messaggi distinti", async () => {
  for (const [message, status, expected] of [
    ["INVALID_LOGIN_CREDENTIALS", 400, "non corrette"],
    ["TOO_MANY_ATTEMPTS_TRY_LATER", 429, "Troppe richieste"],
  ] as const) {
    mock(json({ error: { message } }, status));
    await expect(cloudLogin("a", "b")).rejects.toThrow(expected);
  }
});

it("UID incoerente nella risposta Auth non apre sessione", async () => {
  const f = mock(
    json(login),
    json({ users: [{ localId: "other-user", emailVerified: true }] }),
  );
  await expect(cloudOpen("a", "b")).rejects.toThrow("non valida");
  expect(f).toHaveBeenCalledTimes(2);
  expect(cloudActive()).toBe(false);
});
it("archivio troppo grande rifiutato prima della scrittura", async () => {
  const f = mock(json(login), json(user), json(saved()));
  await cloudOpen("a", "b");
  const s = empty();
  s.imports = Array.from({ length: 4000 }, (_, i) => ({
    id: String(i),
    name: "x".repeat(250),
    date: "2026-11-19",
    rows: 1,
    kind: "csv",
  }));
  await expect(cloudSave(s)).rejects.toThrow("troppo grande");
  expect(f).toHaveBeenCalledTimes(3);
});
it("logout durante lettura ignora risposta", async () => {
  await (async () => {
    mock(json(login), json(user));
    await cloudLogin("a", "b");
  })();
  let resolve!: (r: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>((r) => (resolve = r))),
  );
  const work = cloudRead();
  await Promise.resolve();
  cloudLogout();
  resolve(json(saved()));
  await expect(work).rejects.toThrow("Sessione terminata");
  expect(cloudActive()).toBe(false);
});

import { cloudRestore, cloudHasSession } from "./cloud";
function tabSession() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (k: string) => values.get(k) || null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  };
  vi.stubGlobal("sessionStorage", storage);
  storage.setItem(
    "bau-access-session",
    JSON.stringify({ uid: "test-uid", refresh: "test-refresh" }),
  );
  return storage;
}
it("restore renews verified session and reads without creating or writing financial data", async () => {
  const storage = tabSession();
  const f = mock(
    json({
      id_token: "renewed",
      refresh_token: "rotated",
      user_id: "test-uid",
      expires_in: "3600",
    }),
    json(user),
    json(saved()),
  );
  await cloudRestore();
  expect(cloudActive()).toBe(true);
  expect(f).toHaveBeenCalledTimes(3);
  expect(storage.getItem("bau-access-session")).toContain("rotated");
  expect(storage.getItem("bau-access-session")).not.toContain("assets");
  cloudLogout();
  expect(cloudHasSession()).toBe(false);
});
it("restore rejects mismatched owner before reading the archive", async () => {
  tabSession();
  const f = mock(
    json({
      id_token: "renewed",
      refresh_token: "rotated",
      user_id: "different-uid",
      expires_in: "3600",
    }),
  );
  await expect(cloudRestore()).rejects.toThrow("Accesso non valido");
  expect(f).toHaveBeenCalledTimes(1);
  expect(cloudActive()).toBe(false);
  expect(cloudHasSession()).toBe(false);
});
it("temporary network failure retains tab access for retry but never opens an archive", async () => {
  tabSession();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Error("network")));
  await expect(cloudRestore()).rejects.toThrow("Connessione");
  expect(cloudActive()).toBe(false);
  expect(cloudHasSession()).toBe(true);
});
it("revoked access is removed instead of endlessly attempting restore", async () => {
  tabSession();
  mock(json({ error: { message: "TOKEN_EXPIRED" } }, 400));
  await expect(cloudRestore()).rejects.toThrow();
  expect(cloudHasSession()).toBe(false);
});

it("unchanged data and concurrent identical snapshots do not add database writes", async () => {
  const f = mock(json(login), json(user), json(saved()), json(commit(2)));
  const document = await cloudOpen("a", "b");
  await cloudSave(document);
  expect(f).toHaveBeenCalledTimes(3);
  const next = { ...document, customCategories: ["Prova"] };
  await Promise.all([cloudSave(next), cloudSave(next)]);
  expect(f).toHaveBeenCalledTimes(4);
  expect(cloudActive()).toBe(true);
});
it("local validation failure keeps loaded revision usable", async () => {
  const f = mock(json(login), json(user), json(saved()), json(commit(2)));
  await cloudOpen("a", "b");
  await expect(cloudSave({ ...empty(), createdAt: "invalid" })).rejects.toThrow(
    "non validi",
  );
  expect(cloudActive()).toBe(true);
  await cloudSave({ ...empty(), customCategories: ["Prova"] });
  expect(f).toHaveBeenCalledTimes(4);
});
for (const [status, code, message] of [
  [429, "RESOURCE_EXHAUSTED", "Quota"],
  [401, "UNAUTHENTICATED", "Sessione"],
  [400, "INVALID_ARGUMENT", "formato"],
  [503, "UNAVAILABLE", "temporaneamente"],
] as const)
  it(`save reports ${code} without retrying or claiming success`, async () => {
    const f = mock(
      json(login),
      json(user),
      json(saved()),
      json({ error: { status: code, message: "backend detail" } }, status),
    );
    await cloudOpen("a", "b");
    await expect(
      cloudSave({ ...empty(), customCategories: ["Prova"] }),
    ).rejects.toThrow(message);
    expect(f).toHaveBeenCalledTimes(4);
    expect(cloudActive()).toBe(false);
  });

import { recordFields } from "./cloud-records";
import { emptyBilancio, newAccount } from "./bilancio";
it("v2 read followed by one correction sends only changed movement and revision with original updateTime", async () => {
  const s = emptyBilancio();
  s.assets = [newAccount("Test", "", "EUR", "", "")];
  s.movements = [
    {
      id: "synthetic",
      assetId: s.assets[0].id,
      date: "2026-02-10",
      amount: "-7",
      currency: "EUR",
      description: "Example",
      category: "Alimentari",
      movementKind: "expense",
    },
  ];
  const fields = { ...recordFields(s), revision: { integerValue: "8" } };
  const f = mock(
    json(login),
    json(user),
    json({ fields, updateTime: "rev-8" }),
    json(commit(9)),
  );
  expect(await cloudOpen("a", "b")).toEqual(s);
  s.movements[0].category = "Shopping";
  await cloudSave(s);
  expect(f).toHaveBeenCalledTimes(4);
  const write = JSON.parse(f.mock.calls[3][1].body).writes[0];
  expect(write.currentDocument).toEqual({ updateTime: "rev-8" });
  expect(write.updateMask.fieldPaths).toHaveLength(2);
  expect(write.updateMask.fieldPaths).toContain("revision");
  expect(write.update.fields.payload).toBeUndefined();
  expect(write.update.fields.records.mapValue.fields.assets).toBeUndefined();
  expect(write.update.fields.revision.integerValue).toBe("9");
});
it("legacy archive is migrated only at explicit changed save, atomically with revision", async () => {
  const f = mock(json(login), json(user), json(saved()), json(commit(2)));
  const s = await cloudOpen("a", "b");
  expect(f).toHaveBeenCalledTimes(3);
  await cloudSave({ ...s, customCategories: ["Test"] });
  const write = JSON.parse(f.mock.calls[3][1].body).writes[0];
  expect(write.update.fields.storageVersion.integerValue).toBe("2");
  expect(write.updateMask.fieldPaths).toEqual([
    "storageVersion",
    "payload",
    "records",
    "revision",
  ]);
});
it("future storage versions fail closed instead of treating them as legacy", async () => {
  mock(
    json(login),
    json(user),
    json({
      ...saved(),
      fields: { ...saved().fields, storageVersion: { integerValue: "3" } },
    }),
  );
  await expect(cloudOpen("a", "b")).rejects.toThrow("leggere");
  expect(cloudActive()).toBe(false);
});
