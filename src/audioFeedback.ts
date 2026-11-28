function playToneSequence(
  frequencies: number[],
  oscillatorType: OscillatorType,
  spacing: number,
  duration: number,
) {
  try {
    const context = new AudioContext()
    const now = context.currentTime
    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = oscillatorType
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0, now + index * spacing)
      gain.gain.linearRampToValueAtTime(
        0.12,
        now + index * spacing + 0.02,
      )
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + index * spacing + duration,
      )
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(now + index * spacing)
      oscillator.stop(now + index * spacing + duration + 0.02)
    })
    window.setTimeout(
      () => void context.close(),
      (frequencies.length * spacing + duration + 0.2) * 1_000,
    )
  } catch {
    // Audio feedback is optional; visible feedback remains available.
  }
}

export function playSuccessJingle() {
  playToneSequence([523.25, 659.25, 783.99], 'sine', 0.13, 0.38)
}

export function playIncorrectSound() {
  playToneSequence([220, 174.61, 130.81], 'triangle', 0.18, 0.42)
}
