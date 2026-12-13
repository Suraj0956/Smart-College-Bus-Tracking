const router = require('express').Router();
const c = require('../controllers/notificationController');
const { authenticate } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParam } = require('../middlewares/validators');

router.use(authenticate);
router.get('/', c.list);
router.patch('/read-all', c.markAllRead);
router.patch('/:id/read', idParam, validate, c.markRead);

module.exports = router;