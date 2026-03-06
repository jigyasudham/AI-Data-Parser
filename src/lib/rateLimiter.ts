/**
 * Rate Limiter Utility
 * Provides optional rate limiting for API calls to prevent quota exceeded errors
 */

export interface RateLimitConfig {
  enabled: boolean;
  requestsPerMinute: number;
  delayBetweenRequests: number; // milliseconds
  maxRetries: number;
  retryDelayBase: number; // base delay for exponential backoff in ms
}

const RATE_LIMIT_STORAGE_KEY = 'rate_limit_config';

export const DEFAULT_RATE_LIMIT_CONFIG: RateLimitConfig = {
  enabled: false,
  requestsPerMinute: 10,
  delayBetweenRequests: 1000,
  maxRetries: 3,
  retryDelayBase: 2000,
};

export function loadRateLimitConfig(): RateLimitConfig {
  try {
    const stored = localStorage.getItem(RATE_LIMIT_STORAGE_KEY);
    if (stored) {
      return { ...DEFAULT_RATE_LIMIT_CONFIG, ...JSON.parse(stored) };
    }
  } catch {
    // Fall through to default
  }
  return DEFAULT_RATE_LIMIT_CONFIG;
}

export function saveRateLimitConfig(config: RateLimitConfig): void {
  localStorage.setItem(RATE_LIMIT_STORAGE_KEY, JSON.stringify(config));
}

class RateLimiter {
  private requestTimestamps: number[] = [];
  private config: RateLimitConfig;

  constructor(config?: RateLimitConfig) {
    this.config = config || loadRateLimitConfig();
  }

  updateConfig(config: RateLimitConfig) {
    this.config = config;
  }

  /**
   * Check if we can make a request based on the rate limit
   */
  canMakeRequest(): boolean {
    if (!this.config.enabled) return true;

    const now = Date.now();
    const windowStart = now - 60000; // 1 minute window
    
    // Clean up old timestamps
    this.requestTimestamps = this.requestTimestamps.filter(ts => ts > windowStart);
    
    return this.requestTimestamps.length < this.config.requestsPerMinute;
  }

  /**
   * Get the wait time before the next request can be made
   */
  getWaitTime(): number {
    if (!this.config.enabled) return 0;
    if (this.canMakeRequest()) return this.config.delayBetweenRequests;

    const now = Date.now();
    const windowStart = now - 60000;
    const oldestInWindow = this.requestTimestamps.find(ts => ts > windowStart);
    
    if (oldestInWindow) {
      return oldestInWindow + 60000 - now + this.config.delayBetweenRequests;
    }
    
    return this.config.delayBetweenRequests;
  }

  /**
   * Record a request timestamp
   */
  recordRequest() {
    this.requestTimestamps.push(Date.now());
  }

  /**
   * Wait for rate limit to allow a new request
   */
  async waitForSlot(signal?: AbortSignal): Promise<void> {
    if (!this.config.enabled) return;

    while (!this.canMakeRequest()) {
      const waitTime = this.getWaitTime();
      await this.delay(Math.min(waitTime, 5000), signal);
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    }

    // Apply minimum delay between requests
    if (this.config.delayBetweenRequests > 0) {
      await this.delay(this.config.delayBetweenRequests, signal);
    }
  }

  private delay(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(resolve, ms);
      signal?.addEventListener('abort', () => {
        clearTimeout(timeout);
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
  }

  /**
   * Calculate retry delay with exponential backoff
   */
  getRetryDelay(attemptNumber: number): number {
    return this.config.retryDelayBase * Math.pow(2, attemptNumber);
  }

  getConfig(): RateLimitConfig {
    return { ...this.config };
  }

  isEnabled(): boolean {
    return this.config.enabled;
  }

  getMaxRetries(): number {
    return this.config.maxRetries;
  }
}

// Singleton instance
let rateLimiterInstance: RateLimiter | null = null;

export function getRateLimiter(): RateLimiter {
  if (!rateLimiterInstance) {
    rateLimiterInstance = new RateLimiter();
  }
  return rateLimiterInstance;
}

export function resetRateLimiter(config?: RateLimitConfig): RateLimiter {
  rateLimiterInstance = new RateLimiter(config);
  return rateLimiterInstance;
}
