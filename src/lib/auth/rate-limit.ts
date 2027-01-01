import { prisma } from '@/lib/db/client';

const attempts = new Map<string, { count: number; resetAt: number }>();

const MAX_ATTEMPTS = 5;
const WINDOW_SECONDS = 300; // 5 minutes

export function checkRateLimit(
  key: string,
  maxAttempts = MAX_ATTEMPTS,
  windowSeconds = WINDOW_SECONDS
): {
  allowed: boolean;
  retryAfterSeconds?: number;
} {
  const now = Date.now();
  const record = attempts.get(key);

  if (!record || now > record.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true };
  }

  if (record.count >= maxAttempts) {
    const retryAfterSeconds = Math.ceil((record.resetAt - now) / 1000);
    return { allowed: false, retryAfterSeconds };
  }

  record.count++;
  return { allowed: true };
}

/**
 * 跨 Serverless 執行個體有效的資料庫節流檢查（以 AuditEvent 計數）
 */
export async function checkPersistentRateLimit(params: {
  action: string;
  ip: string;
  maxAttempts: number;
  windowSeconds: number;
}): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const { action, ip, maxAttempts, windowSeconds } = params;
  if (!ip || ip === 'unknown') {
    return checkRateLimit(`${action}:unknown`, maxAttempts, windowSeconds);
  }

  try {
    const since = new Date(Date.now() - windowSeconds * 1000);
    const count = await prisma.auditEvent.count({
      where: {
        action,
        ip,
        createdAt: { gte: since },
      },
    });
    if (count >= maxAttempts) {
      return { allowed: false, retryAfterSeconds: windowSeconds };
    }
    return { allowed: true };
  } catch (error) {
    console.error('Persistent rate limit fallback:', error);
    return checkRateLimit(`${action}:${ip}`, maxAttempts, windowSeconds);
  }
}

// Cleanup old entries periodically
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, record] of attempts) {
      if (now > record.resetAt) {
        attempts.delete(key);
      }
    }
  }, 60000);
}
