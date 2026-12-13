const router = require('express').Router();
const c = require('../controllers/statsController');
const { authenticate, authorize } = require('../middlewares/auth');

router.get('/', authenticate, authorize('ADMIN', 'MANAGER'), c.overview);

module.exports = router;