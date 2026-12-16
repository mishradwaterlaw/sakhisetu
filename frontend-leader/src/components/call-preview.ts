// Allocation notifications currently use an English script, even for Kannada profiles.
export function spokenWorkload(text: string) {
  return text
    .replace(/\bORD-([A-Z0-9]+)\b/g, (_, code: string) => "O R D, " + code.split("").join(" "))
    .replace(/\bcheck_and_pack\b/g, "check and pack")
    .replace(/\b1 units\b/g, "1 unit")
    .replace(/ *\(~(\d+)m\)/g, ", about $1 minutes")
    .replace(/; /g, ". ");
}

export function localEnglishVoice(voices: SpeechSynthesisVoice[]) {
  const english = voices.filter((v) => v.localService && /^en([-_]|$)/i.test(v.lang));
  return english.find((v) => /^en[-_]IN$/i.test(v.lang))
    ?? english.find((v) => v.default)
    ?? english.find((v) => v.name === "Samantha")
    ?? english[0];
}
