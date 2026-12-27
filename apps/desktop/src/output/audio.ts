export function audio(volume: number) {
  const playing = new Set<HTMLAudioElement>()
  return {
    play(src: string) {
      const sound = new Audio(src)
      sound.volume = volume
      playing.add(sound)
      sound.onended = () => playing.delete(sound)
      void sound.play().catch(() => playing.delete(sound))
    },
    pause() { playing.forEach(s => s.pause()) },
    resume() { playing.forEach(s => { void s.play().catch(() => playing.delete(s)) }) },
    dispose() {
      playing.forEach(s => s.pause())
      playing.clear()
    },
  }
}
