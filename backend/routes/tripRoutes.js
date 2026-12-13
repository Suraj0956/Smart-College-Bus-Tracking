const router = require('express').Router();
const c = require('../controllers/tripController');
const { authenticate, authorize } = require('../middlewares/auth');

router.use(authenticate);
router.post('/start', authorize('DRIVER'), c.start);
router.post('/end', authorize('DRIVER'), c.end);
router.get('/active', authorize('DRIVER', 'STUDENT', 'ADMIN', 'MANAGER'), c.active);
router.get('/', authorize('DRIVER', 'STUDENT', 'ADMIN', 'MANAGER'), c.history);

module.exports = router;