const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }
  try {
    req.user = jwt.verify(header.slice(7), process.env.JWT_SECRET || 'change-this-secret');
    next();
  } catch (_) 
  {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

function authorize(...roles) 
{
  return (req, res, next) => 
    {
    if (!roles.includes(req.user.role)) 
      {
      return res.status(403).json({ success: false, message: 'Insufficient permissions' });
    }
    next();
  };
}

module.exports = { authenticate, authorize };
