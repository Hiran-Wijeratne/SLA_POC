const logger = require('../../utils/logger');

/**
 * Simple circuit breaker for OneMap API calls.
 *
 * States:
 *   CLOSED  — normal operation, requests pass through
 *   OPEN    — too many failures, requests are immediately rejected
 *   HALF_OPEN — after cooldown, one request is allowed to test recovery
 */
class CircuitBreaker {
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold || 5;
    this.cooldownMs = options.cooldownMs || 30000; // 30 seconds
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.lastFailureTime = null;
  }

  async call(fn) {
    if (this.state === 'OPEN') {
      // Check if cooldown has passed
      if (Date.now() - this.lastFailureTime >= this.cooldownMs) {
        this.state = 'HALF_OPEN';
        logger.info('CircuitBreaker: Entering HALF_OPEN state, testing recovery...');
      } else {
        const retryIn = Math.ceil((this.cooldownMs - (Date.now() - this.lastFailureTime)) / 1000);
        throw new Error(`OneMap service unavailable (circuit OPEN). Retry in ${retryIn}s.`);
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  onSuccess() {
    if (this.state === 'HALF_OPEN') {
      logger.info('CircuitBreaker: Recovery confirmed, returning to CLOSED state.');
    }
    this.failureCount = 0;
    this.state = 'CLOSED';
  }

  onFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
      logger.warn(`CircuitBreaker: OPEN after ${this.failureCount} failures. Cooldown: ${this.cooldownMs}ms`);
    }
  }

  getStatus() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      lastFailure: this.lastFailureTime ? new Date(this.lastFailureTime).toISOString() : null,
    };
  }
}

// Shared instance for all OneMap calls
const onemapBreaker = new CircuitBreaker({
  failureThreshold: 5,
  cooldownMs: 30000,
});

module.exports = { CircuitBreaker, onemapBreaker };
