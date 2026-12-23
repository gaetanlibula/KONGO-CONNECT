export function speakText(
  text: string,
  locale: string,
  rate = 1,
  onMessage: (message: string) => void
) {
  if (!text.trim()) {
    onMessage('Écrivez ou dictez un texte à écouter.');
    return;
  }

  if (!('speechSynthesis' in window)) {
    onMessage('Lecture audio indisponible sur cet appareil.');
    return;
  }

  const synthesis = window.speechSynthesis;

  synthesis.cancel();

  const voices = synthesis.getVoices();

  const voice = voices.find(
    v => v.lang.toLowerCase() === locale.toLowerCase()
  ) || voices.find(
    v => v.lang.split('-')[0].toLowerCase()
      === locale.split('-')[0].toLowerCase()
  );

  if (!voice && voices.length > 0) {
    onMessage('Aucune voix compatible avec cette langue.');
    return;
  }

  const audio = new SpeechSynthesisUtterance(text);

  audio.lang = locale;
  audio.rate = rate;
  audio.volume = 1;
  audio.pitch = 1;

  if (voice) audio.voice = voice;

  audio.onstart = () => onMessage('Lecture audio en cours...');

  audio.onend = () => onMessage('Lecture terminée.');

  audio.onerror = event => {
    onMessage('Lecture impossible : ' + event.error);
  };

  try {
    synthesis.speak(audio);
    if (synthesis.paused) synthesis.resume();
  } catch {
    onMessage('Impossible de démarrer la lecture.');
  }
}
