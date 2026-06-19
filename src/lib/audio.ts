const apiBaseUrl = import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:3001';

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }

      reject(new Error('Audio recording could not be encoded for upload.'));
    };

    reader.onerror = () => {
      reject(new Error('Audio recording could not be read.'));
    };

    reader.readAsDataURL(blob);
  });
}

async function parseError(response: Response) {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? `Request failed with status ${response.status}.`;
  } catch {
    return `Request failed with status ${response.status}.`;
  }
}

export async function transcribeAudio(blob: Blob) {
  const audioDataUrl = await blobToDataUrl(blob);
  const response = await fetch(`${apiBaseUrl}/api/transcribe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ audioDataUrl })
  });

  if (!response.ok) {
    throw new Error(await parseError(response));
  }

  const data = (await response.json()) as { transcript?: string };
  const transcript = data.transcript?.trim();

  if (!transcript) {
    throw new Error('Speech-to-text returned an empty transcript.');
  }

  return transcript;
}
