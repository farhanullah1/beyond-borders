import rateLimit from "express-rate-limit";

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 attempts per IP per 15 min window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many authentication attempts from this IP. Please try again later.",
  },
});

export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_WINDOW_MINUTES = 15;

function minutesUntil(reset: Date | undefined) {
  if (!reset) return LOGIN_WINDOW_MINUTES;
  return Math.max(1, Math.ceil((reset.getTime() - Date.now()) / 60000));
}

// Failed logins for one account from one network. Successful logins don't count, so a user who
// mistypes once and then gets it right starts fresh. The IP-wide limiter above still applies.
export const loginAttemptLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MINUTES * 60 * 1000,
  max: LOGIN_MAX_ATTEMPTS,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 255) : "";
    return `${req.ip}|${email}`;
  },
  handler: (req, res) => {
    const minutes = minutesUntil(req.rateLimit?.resetTime);
    res.status(429).json({
      error: `Too many wrong passwords. For your safety, logins for this account are paused. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      attempts_left: 0,
      retry_after_minutes: minutes,
    });
  },
});
