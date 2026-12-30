import jwt from 'jsonwebtoken';

const cookie = 'sweety_session';
const lifetime = 8 * 60 * 60;

export function session({ jwtSecret, nodeEnv }) {
  const options = {
    httpOnly: true, sameSite: 'strict', secure: nodeEnv === 'production', path: '/api',
  };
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

    requireAuth(req, res, next) {
      let claims;
      try {
        claims = jwt.verify(req.cookies[cookie], jwtSecret, { algorithms: ['HS256'] });
      } catch {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      if (!Number.isInteger(claims.exp) || typeof claims.sub !== 'string' ||
          !/^[1-9]\d{0,18}$/.test(claims.sub) || BigInt(claims.sub) > 9223372036854775807n) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      req.user = { id: claims.sub };
      next();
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
