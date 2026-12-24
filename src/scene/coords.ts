export function boardPos(file: number, rank: number, flipped: boolean): [number, number, number] {
  return [
    flipped ? 3.5 - file : file - 3.5,
    0,
    flipped ? rank - 3.5 : 3.5 - rank,
  ]
}

export function squarePos(square: string, flipped: boolean): [number, number, number] {
  return boardPos(square.charCodeAt(0) - 97, Number(square[1]) - 1, flipped)
}

export function squareName(file: number, rank: number): string {
  return `${'abcdefgh'[file]}${rank + 1}`
}
