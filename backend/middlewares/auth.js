const jwt = require('jsonwebtoken');
const sso = require('../utils/sso');

// A request needs BOTH:
//   - a valid IPMCS token (says which job the session is on), and
//   - the shared eil_sso cookie for the SAME person.
// The cookie is the only proof of who is signed in: signing out anywhere (gateway or
// any module), the cookie expiring, or another person signing in on this browser
// ends this IPMCS session at once. The role is not taken from the token — it is
// worked out live per unit (middlewares/unit.js).
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing auth token' });

  let user;
  try {
    user = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  const signedIn = sso.currentUserId(req);
  if (!signedIn || signedIn.toUpperCase() !== String(user.empId).toUpperCase()) {
    return res.status(401).json({ error: 'You were signed out, or another person signed in on this browser — sign in again', code: 'SIGNED_OUT' });
  }
  req.user = user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires role: ${roles.join(' or ')}` });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
