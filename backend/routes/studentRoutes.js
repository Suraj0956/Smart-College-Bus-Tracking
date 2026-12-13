const router = require('express').Router();
const { body } = require('express-validator');
const c = require('../controllers/studentController');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParam } = require('../middlewares/validators');

const rules = (create) => {
  const f = (n) => (create ? body(n) : body(n).optional());
  return [
    f('name').trim().notEmpty().withMessage('Name is required'),
    f('enrollmentNo').trim().notEmpty().withMessage('Enrollment number is required'),
    body('phone').optional({ values: 'null' }).isString(),
    body('department').optional({ values: 'null' }).isString(),
    body('year').optional({ values: 'null' }).isInt({ min: 1, max: 6 }).withMessage('Year must be 1-6').toInt(),
    body('busId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid busId').toInt(),
    body('pickupStopId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid pickupStopId').toInt(),
    body('isActive').optional().isBoolean().toBoolean(),
  ];
};

router.use(authenticate);

// Student self-service (must be before /:id)
router.patch(
  '/me',
  authorize('STUDENT'),
  [
    body('name').optional().trim().notEmpty(),
    body('phone').optional({ values: 'null' }).isString(),
    body('department').optional({ values: 'null' }).isString(),
    body('year').optional({ values: 'null' }).isInt({ min: 1, max: 6 }).toInt(),
  ],
  validate,
  c.updateMe
);
router.get('/me/bus', authorize('STUDENT'), c.myBus);

router.get('/', authorize('ADMIN', 'MANAGER'), c.list);
router.post(
  '/',
  authorize('ADMIN'),
  [
    ...rules(true),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ],
  validate,
  c.create
);
router.patch(
  '/:id',
  authorize('ADMIN'),
  idParam,
  [
    ...rules(false),
    body('password').optional().isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ],
  validate,
  c.update
);
router.delete('/:id', authorize('ADMIN'), idParam, validate, c.remove);

module.exports = router;