import jwt from 'jsonwebtoken';

const cookie = 'sweety_session';
const lifetime = 8 * 60 * 60;

export function session({ jwtSecret, nodeEnv }) {
  const options = {
    httpOnly: true, sameSite: 'strict', secure: nodeEnv === 'production', path: '/api',
  };
  function verify(req, res, next, allowMissing = false) {
    let claims;
    try {
      claims = jwt.verify(req.cookies[cookie], jwtSecret, { algorithms: ['HS256'] });
    } catch {
      if (allowMissing) return next();
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!Number.isInteger(claims.exp) || typeof claims.sub !== 'string' ||
        !/^[1-9]\d{0,18}$/.test(claims.sub) || BigInt(claims.sub) > 9223372036854775807n) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    // The optional header can only reject a request, never grant access.
    const expected = req.get('X-Expected-User-Id');
    if (expected !== undefined && expected !== claims.sub) {
      return res.status(412).json({ error: 'Account changed. Please check your session.' });
    }
    req.user = { id: claims.sub };
    next();
  }
  return {
    issue(res, id) {
      const token = jwt.sign({}, jwtSecret, {
        algorithm: 'HS256', subject: String(id), expiresIn: lifetime,
      });
      res.cookie(cookie, token, { ...options, maxAge: lifetime * 1000 });
    },

    clear(res) {
      res.clearCookie(cookie, options);
    },

    requireAuth: verify,
    checkLogout(req, res, next) {
      return verify(req, res, next, true);
    },
  };
}

export function checkOrigin(allowed) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('Origin');
    const hasBrowserMetadata = req.get('Sec-Fetch-Site') !== undefined;
    if (origin === undefined ? hasBrowserMetadata : origin !== allowed) {
      return res.status(403).json({ error: 'Forbidden origin' });
    }
    next();
  };
}
