// Calls to the server-side AI proxy. Errors carry a message that can be shown as it is.

const ENDPOINT = new URL('../../api/openrouter', import.meta.url);

const NOT_HERE = 'AI writing is not available on this copy of ScentWorld because it has no server. Everything else works.';
const UNUSABLE = 'The AI service did not give a usable answer. Please try again.';

function messageFor(status) {
  if ([404, 405, 501].includes(status)) return NOT_HERE;
  if (status === 400) return 'The AI service takes up to 40 notes with plain names. Remove some notes and try again.';
  if (status === 429) return 'The free AI service is busy. Wait a minute, then try again.';
  if (status === 503) return 'AI writing has not been set up on this server yet.';
  if (status === 504) return 'The AI service took too long. Please try again.';
  return UNUSABLE;
}

async function ask(task, mix) {
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, mix: { top: mix.top, heart: mix.heart, base: mix.base } }),
      signal: AbortSignal.timeout(30000)
    });
  } catch (error) {
    throw new Error(error.name === 'TimeoutError' ? messageFor(504) : 'Could not reach the AI service. Check your connection and try again.', { cause: error });
  }
  if (!response.ok) throw new Error(messageFor(response.status));
  try {
    return await response.json();
  } catch (error) {
    throw new Error(UNUSABLE, { cause: error });
  }
}

/** Resolves to {name, description}. */
export async function dream(mix) {
  const result = await ask('dream', mix);
  if (typeof result?.name !== 'string' || typeof result?.description !== 'string') throw new Error(UNUSABLE);
  return result;
}

/** Resolves to {critique}. */
export async function critique(mix) {
  const result = await ask('critique', mix);
  if (typeof result?.critique !== 'string') throw new Error(UNUSABLE);
  return result;
}
