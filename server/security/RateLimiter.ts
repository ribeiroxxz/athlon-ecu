export class RateLimiter {
  private readonly buckets = new Map<number, { tokens: number; last: number }>();
  allow(source: number, now = Date.now(), cost = 1): boolean {
    const bucket = this.buckets.get(source) ?? { tokens: 16, last: now };
    bucket.tokens = Math.min(16, bucket.tokens + Math.max(0, now - bucket.last) / 500);
    bucket.last = now;
    const allowed = bucket.tokens >= cost;
    if (allowed) bucket.tokens -= cost;
    this.buckets.set(source, bucket);
    return allowed;
  }
  drop(source: number): void { this.buckets.delete(source); }
}
