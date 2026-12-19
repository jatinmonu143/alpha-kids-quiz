const cache = new Map();
let unlocked = false;
let listenersBound = false;

function getAudio(path) {
  if (typeof window === "undefined") return null;
  if (!cache.has(path)) {
    const audio = new Audio(path);
    audio.preload = "auto";
    cache.set(path, audio);
  }
  return cache.get(path);
}

export function unlockAudio() {
  if (typeof window === "undefined" || unlocked) return;
  unlocked = true;
  try {
    const audio = getAudio("/sounds/click.mp3");
    if (!audio) return;
    const prevMuted = audio.muted;
    audio.muted = true;
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise?.then) {
      playPromise
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = prevMuted;
        })
        .catch(() => {
          audio.muted = prevMuted;
        });
    } else {
      audio.muted = prevMuted;
    }
  } catch (_) {}
}

export function bindAudioUnlock() {
  if (typeof window === "undefined" || listenersBound) return;
  listenersBound = true;
  const unlock = () => {
    unlockAudio();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("touchstart", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("touchstart", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

export function playSound(path, volume = 0.6) {
  if (typeof window === "undefined") return;
  try {
    const audio = getAudio(path);
    if (!audio) return;
    audio.volume = volume;
    audio.muted = false;
    audio.currentTime = 0;
    const playPromise = audio.play();
    if (playPromise?.catch) playPromise.catch(() => {});
  } catch (_) {}
}
