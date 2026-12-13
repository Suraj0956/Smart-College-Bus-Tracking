const { param } = require('express-validator');

exports.idParam = param('id').isInt({ min: 1 }).withMessage('Invalid id').toInt();