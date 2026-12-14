// Entries have a common lifetime and are ordered by insertion time.
export class ExpiringMap<T> {
  private readonly entries = new Map<string, { value: T; until: number }>();

  constructor(
    private readonly capacity: number,
    private readonly lifetimeMs: number,
  ) {}

  get(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return;
    if (entry.until > Date.now()) return entry.value;
    this.entries.delete(key);
  }

  set(key: string, value: T) {
    this.entries.delete(key);
    if (this.entries.size >= this.capacity) {
      const oldest = this.entries.keys().next();
      if (!oldest.done) this.entries.delete(oldest.value);
    }
    this.entries.set(key, { value, until: Date.now() + this.lifetimeMs });
  }

  delete(key: string) {
    this.entries.delete(key);
  }

  prune() {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.until > now) break;
      this.entries.delete(key);
    }
  }
}

export class AuthLimits {
  private readonly attempts = new ExpiringMap<{ count: number }>(10000, 60000);

  allowed(key: string, limit: number) {
    const rate = this.attempts.get(key);
    if (!rate) this.attempts.set(key, { count: 1 });
    else if (rate.count >= limit) return false;
    else rate.count++;
    return true;
  }

  credentials(ip: string, email: string, register: boolean) {
    const action = register ? "register" : "login";
    return (
      this.allowed(`${action}-ip:${ip}`, register ? 20 : 40) &&
      this.allowed(`${action}:${ip}:${email}`, 8)
    );
  }

  signedIn(ip: string, email: string) {
    this.attempts.delete(`login:${ip}:${email}`);
  }
}

// Keep the memory cost of concurrent scrypt jobs bounded. Database and mail I/O
// do not occupy a worker. A finishing worker hands its slot to the oldest waiter.
export class PasswordQueue {
  private active = 0;
  private readonly waiting: Array<() => void> = [];
  async run<T>(job: () => Promise<T>): Promise<T | undefined> {
    if (this.active < 3) this.active++;
    else {
      if (this.waiting.length >= 9) return;
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    }
    try {
      return await job();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active--;
    }
  }
}
