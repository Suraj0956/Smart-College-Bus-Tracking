const router = require('express').Router();
const { body } = require('express-validator');
const c = require('../controllers/busController');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParam } = require('../middlewares/validators');

const rules = (create) => {
  const f = (n) => (create ? body(n) : body(n).optional());
  return [
    f('busNumber').trim().notEmpty().withMessage('Bus number is required'),
    f('registrationNo').trim().notEmpty().withMessage('Registration number is required'),
    f('capacity').isInt({ min: 1, max: 100 }).withMessage('Capacity must be 1-100').toInt(),
    body('status').optional().isIn(['ACTIVE', 'MAINTENANCE', 'INACTIVE']).withMessage('Invalid status'),
    body('routeId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid routeId').toInt(),
    body('driverId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid driverId').toInt(),
  ];
};

router.use(authenticate);
router.get('/', authorize('ADMIN', 'MANAGER'), c.list);
router.get('/:id', authorize('ADMIN', 'MANAGER'), idParam, validate, c.getOne);
router.post('/', authorize('ADMIN'), rules(true), validate, c.create);
router.patch('/:id', authorize('ADMIN'), idParam, rules(false), validate, c.update);
router.delete('/:id', authorize('ADMIN'), idParam, validate, c.remove);

module.exports = router;