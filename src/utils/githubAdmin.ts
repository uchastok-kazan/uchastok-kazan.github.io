import type { CatalogData } from '../data/catalog';

export const GITHUB_REPO_OWNER = 'uchastok-kazan';
export const GITHUB_REPO_NAME = 'uchastok-kazan.github.io';
export const GITHUB_BRANCH = 'main';
export const CATALOG_FILE_PATH = 'public/catalog-data.json';
const TOKEN_STORAGE_KEY = 'vu_owner_github_token_v1';

export function getSavedToken(): string {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token.trim());
  } catch {
    // ignore storage errors
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function apiHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export async function verifyGitHubAccess(token: string): Promise<{
  ok: boolean;
  canWrite: boolean;
  error?: string;
}> {
  const clean = token.trim();
  if (!clean) return { ok: false, canWrite: false, error: 'Введите ключ доступа' };

  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}`,
      { headers: apiHeaders(clean), cache: 'no-store' }
    );
    if (res.status === 401) {
      return { ok: false, canWrite: false, error: 'Ключ не подошёл или устарел. Проверьте, что скопировали его полностью.' };
    }
    if (res.status === 403 || res.status === 404) {
      return { ok: false, canWrite: false, error: 'У этого ключа нет доступа к сайту uchastok-kazan.github.io.' };
    }
    if (!res.ok) {
      return { ok: false, canWrite: false, error: `Ошибка связи с GitHub (${res.status}).` };
    }
    const repo = (await res.json()) as { permissions?: { push?: boolean } };
    const canWrite = Boolean(repo.permissions?.push);
    if (!canWrite) {
      return {
        ok: false,
        canWrite: false,
        error: 'Ключ только для чтения. При создании выберите «Contents → Read and write».',
      };
    }
    return { ok: true, canWrite: true };
  } catch {
    return { ok: false, canWrite: false, error: 'Нет соединения с сервером. Проверьте интернет.' };
  }
}

export async function loadCatalogFromGitHub(token: string): Promise<{
  data: CatalogData;
  sha: string;
}> {
  const url = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/contents/${CATALOG_FILE_PATH}?ref=${GITHUB_BRANCH}&t=${Date.now()}`;
  const res = await fetch(url, { headers: apiHeaders(token), cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Не удалось загрузить данные с GitHub (${res.status})`);
  }
  const json = (await res.json()) as { content: string; sha: string };
  const parsed = JSON.parse(base64ToUtf8(json.content)) as CatalogData;
  return { data: parsed, sha: json.sha };
}

export async function saveCatalogToGitHub(
  token: string,
  data: CatalogData,
  sha: string,
  commitMessage = 'update: правки каталога из кабинета владельца'
): Promise<{ newSha: string }> {
  const url = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/contents/${CATALOG_FILE_PATH}`;
  const pretty = JSON.stringify(data, null, 2) + '\n';

  const put = async (currentSha: string) =>
    fetch(url, {
      method: 'PUT',
      headers: apiHeaders(token),
      body: JSON.stringify({
        message: commitMessage,
        content: utf8ToBase64(pretty),
        sha: currentSha,
        branch: GITHUB_BRANCH,
      }),
    });

  let res = await put(sha);

  // If file was updated from another device, refresh sha and retry once
  if (res.status === 409) {
    const latest = await loadCatalogFromGitHub(token);
    res = await put(latest.sha);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Не удалось сохранить на сайт (${res.status}): ${errText.slice(0, 140)}`);
  }

  const result = (await res.json()) as { content?: { sha?: string } };
  return { newSha: result.content?.sha || sha };
}

async function compressImageToJpegBase64(file: File, maxDim = 1400, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл изображения'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Формат файла не поддерживается'));
      img.onload = () => {
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Не удалось сжать изображение'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl.replace(/^data:image\/jpeg;base64,/, ''));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadPhotoToGitHub(
  token: string,
  file: File,
  plotId: string
): Promise<string> {
  const safeId = plotId.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'plot';
  const fileName = `${safeId}-${Date.now()}.jpg`;
  const repoPath = `public/photos/uploads/${fileName}`;
  const b64 = await compressImageToJpegBase64(file);

  const url = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/contents/${repoPath}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: apiHeaders(token),
    body: JSON.stringify({
      message: `photo: загрузка фото для ${safeId}`,
      content: b64,
      branch: GITHUB_BRANCH,
    }),
  });

  if (!res.ok) {
    throw new Error(`Ошибка загрузки фото (${res.status})`);
  }

  return `./photos/uploads/${fileName}`;
}
