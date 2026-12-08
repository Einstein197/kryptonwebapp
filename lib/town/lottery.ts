// Pure flavor content - fictional Kryptonville lottery numbers for the
// news ticker. No gameplay logic reads this.
export function randomLotteryNumbers(): number[] {
  const pool = Array.from({ length: 60 }, (_, i) => i + 1);
  const picked: number[] = [];
  while (picked.length < 6) {
    const index = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked.sort((a, b) => a - b);
}

export function formatLotteryNumbers(numbers: number[]): string {
  return numbers.map((n) => String(n).padStart(2, "0")).join(", ");
}
