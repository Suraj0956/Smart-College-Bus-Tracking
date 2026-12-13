const router = require('express').Router();
const { body } = require('express-validator');
const c = require('../controllers/stopController');
const { authenticate, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { idParam } = require('../middlewares/validators');

const rules = (create) => {
  const f = (n) => (create ? body(n) : body(n).optional());
  return [
    f('name').trim().notEmpty().withMessage('Name is required'),
    f('latitude').isFloat({ min: -90, max: 90 }).withMessage('Latitude must be between -90 and 90').toFloat(),
    f('longitude').isFloat({ min: -180, max: 180 }).withMessage('Longitude must be between -180 and 180').toFloat(),
    body('radiusM').optional().isInt({ min: 20, max: 1000 }).withMessage('Radius must be 20-1000 m').toInt(),
  ];
};

router.use(authenticate);
router.get('/', authorize('ADMIN', 'MANAGER'), c.list);
router.post('/', authorize('ADMIN'), rules(true), validate, c.create);
router.patch('/:id', authorize('ADMIN'), idParam, rules(false), validate, c.update);
router.delete('/:id', authorize('ADMIN'), idParam, validate, c.remove);

module.exports = router;