// A small dot grid keeps the two wordmarks independent of a proprietary font.
const letters: Record<string, number[]> = {
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  T: [31, 4, 4, 4, 4, 4, 4],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  G: [14, 17, 16, 23, 17, 17, 14],
  X: [17, 17, 10, 4, 10, 17, 17],
  E: [31, 16, 16, 30, 16, 16, 31],
  A: [14, 17, 17, 31, 17, 17, 17],
  R: [30, 17, 17, 30, 20, 18, 17],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 2, 4, 8, 31],
  "3": [30, 1, 1, 14, 1, 1, 30],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
}
export function Matrix({ text, height }: { text: string; height: number }) {
  let x = 0
  const dots: string[] = []
  for (const c of text.toUpperCase()) {
    letters[c]?.forEach((row, y) => {
      for (let i = 0; i < 5; i++)
        if (row & (16 >> i)) dots.push("M" + (x + i + 0.5) + " " + (y + 0.5) + "h.01")
    })
    x += c === " " ? 3 : 6
  }
  return (
    <svg
      role="img"
      aria-label={text}
      height={height}
      width={((x - 1) * height) / 7}
      viewBox={"0 0 " + (x - 1) + " 7"}
    >
      <path stroke="currentColor" strokeWidth=".79" strokeLinecap="round" d={dots.join("")} />
    </svg>
  )
}
