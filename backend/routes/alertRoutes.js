const router = require('express').Router();
const { query } = require('express-validator');
const c = require('../controllers/alertController');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParam } = require('../middlewares/validators');

router.use(authenticate);
router.get(
  '/',
  authorize('ADMIN', 'MANAGER'),
  [query('status').optional().isIn(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']).withMessage('Invalid status')],
  validate,
  c.list
);
router.patch('/:id/acknowledge', authorize('ADMIN'), idParam, validate, c.acknowledge);
router.patch('/:id/resolve', authorize('ADMIN'), idParam, validate, c.resolve);

module.exports = router;