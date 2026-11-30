import './shims/buffer-global.js';
import { PGlite } from '@electric-sql/pglite';
import {
  createDemoApi,
  type DemoApi,
  type DemoRequest,
  type ImageProcessor,
  type Migration,
} from '@revize/api/demo';
import { coverJpeg, resizeToJpeg } from '../lib/images.js';

/** The demo's PostgreSQL database lives in this browser's IndexedDB under this name. */
const DATABASE_NAME = 'revize-demo';
const COOKIE_KEY = 'revize-demo-cookie';

const sqlFiles = import.meta.glob<string>('../../../api/drizzle/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const migrations: Migration[] = Object.entries(sqlFiles).map(([path, sql]) => ({
  tag: path
    .split('/')
    .pop()!
    .replace(/\.sql$/, ''),
  sql,
}));

/** Thumbnails in the browser instead of sharp. */
const canvasImages: ImageProcessor = {
  async process(data, thumbnailSize) {
    try {
      const { blob, width, height } = await resizeToJpeg(
        new Blob([new Uint8Array(data)]),
        thumbnailSize,
        0.75,
      );
      return { width, height, thumbnail: new Uint8Array(await blob.arrayBuffer()) };
    } catch {
      return null;
    }
  },
  async fit(data, width, height, keepAspect) {
    try {
      const source = new Blob([new Uint8Array(data)]);
      let target = width;
      if (keepAspect) {
        // Not cropped: the width follows the photo's proportions.
        const bitmap = await createImageBitmap(source);
        target = Math.max(1, Math.round((bitmap.width * height) / bitmap.height));
        bitmap.close();
      }
      const blob = await coverJpeg(source, target, height, 0.82);
      return new Uint8Array(await blob.arrayBuffer());
    } catch {
      return null;
    }
  },
};

/**
 * The showcase database built with the demo (`build:demo`, ADR-0023): a first visit starts
 * from it (customer, items, photos, inspections) instead of seeding in the browser.
 */
const snapshots = import.meta.glob<string>('../../demo-data/showcase.tar.gz', {
  query: '?url',
  import: 'default',
  eager: true,
});
const snapshotUrl = Object.values(snapshots)[0];

async function databaseExists(): Promise<boolean> {
  try {
    const databases = await indexedDB.databases();
    return databases.some((d) => d.name === `/pglite/${DATABASE_NAME}`);
  } catch {
    // Unknown: keep whatever is there.
    return true;
  }
}

async function open(): Promise<PGlite> {
  if (snapshotUrl && !(await databaseExists())) {
    try {
      const loadDataDir = await (await fetch(snapshotUrl)).blob();
      return await PGlite.create(`idb://${DATABASE_NAME}`, { loadDataDir });
    } catch {
      // No snapshot (offline first visit): an empty database gets the plain demo data.
    }
  }
  return PGlite.create(`idb://${DATABASE_NAME}`);
}

let started: Promise<{ client: PGlite; api: DemoApi }> | null = null;

function demo() {
  started ??= open().then(async (client) => ({
    client,
    api: await createDemoApi(client, migrations, canvasImages),
  }));
  return started;
}

function readCookie(): string {
  try {
    return localStorage.getItem(COOKIE_KEY) ?? '';
  } catch {
    return '';
  }
}

function storeCookie(header: string) {
  const [pair = ''] = header.split(';');
  try {
    if (pair.endsWith('=')) localStorage.removeItem(COOKIE_KEY);
    else localStorage.setItem(COOKIE_KEY, pair);
  } catch {
    // Private mode: the session lasts until the page is closed.
  }
}

async function bodyOf(body: BodyInit | null | undefined): Promise<DemoRequest['body']> {
  if (body === null || body === undefined) return undefined;
  if (typeof body === 'string') return body;
  if (body instanceof FormData) {
    const fields: Record<string, string> = {};
    let file: { filename: string; mimetype: string; data: Uint8Array } | undefined;
    for (const [name, value] of body) {
      if (typeof value === 'string') fields[name] = value;
      else {
        file = {
          filename: value.name,
          mimetype: value.type,
          data: new Uint8Array(await value.arrayBuffer()),
        };
      }
    }
    return { fields, ...(file ? { file } : {}) };
  }
  throw new Error('Demo: unsupported request body');
}

/**
 * `fetch` for `/api/...` answered by the API running in this browser (ADR-0015). The session
 * cookie is kept in localStorage, so the demo stays signed in like the real app.
 */
export async function demoFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {};
  new Headers(init.headers).forEach((value, key) => (headers[key] = value));
  const cookie = readCookie();
  if (cookie) headers.cookie = cookie;
  const { api } = await demo();
  const response = await api.handle({
    method: init.method ?? 'GET',
    url: input,
    headers,
    body: await bodyOf(init.body),
  });
  const { 'set-cookie': setCookie, ...responseHeaders } = response.headers;
  if (setCookie) storeCookie(setCookie);
  const body =
    response.body instanceof Uint8Array ? new Blob([new Uint8Array(response.body)]) : response.body;
  return new Response(response.status === 204 ? null : body, {
    status: response.status,
    headers: responseHeaders,
  });
}

/** Deletes the demo database; the next request starts again with fresh demo data. */
export async function resetDemo(): Promise<void> {
  if (started) await (await started).client.close();
  started = null;
  try {
    localStorage.removeItem(COOKIE_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(`/pglite/${DATABASE_NAME}`);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}
