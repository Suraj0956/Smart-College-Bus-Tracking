const bcrypt = require('bcrypt');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');

const driverInclude = {
  user: { select: { id: true, name: true, email: true, phone: true, isActive: true } },
  bus: { select: { id: true, busNumber: true } },
};

exports.list = asyncHandler(async (req, res) => {
  const drivers = await prisma.driver.findMany({ include: driverInclude, orderBy: { id: 'asc' } });
  res.json({ drivers });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, email, password, phone, licenseNo } = req.body;
  const user = await prisma.user.create({
    data: {
      name,
      email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 10),
      role: 'DRIVER',
      phone: phone || null,
      driver: { create: { licenseNo } },
    },
    include: { driver: true },
  });
  const driver = await prisma.driver.findUnique({ where: { id: user.driver.id }, include: driverInclude });
  res.status(201).json({ driver });
});

exports.update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.driver.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Driver not found');

  const userData = pick(req.body, ['name', 'phone', 'isActive']);
  if (req.body.password) userData.passwordHash = await bcrypt.hash(req.body.password, 10);

  const driver = await prisma.driver.update({
    where: { id },
    data: {
      ...pick(req.body, ['licenseNo']),
      ...(Object.keys(userData).length ? { user: { update: userData } } : {}),
    },
    include: driverInclude,
  });
  res.json({ driver });
});

// Deleting is blocked (409) if the driver has trip history. Deactivate instead.
exports.remove = asyncHandler(async (req, res) => {
  const existing = await prisma.driver.findUnique({ where: { id: Number(req.params.id) } });
  if (!existing) throw new ApiError(404, 'Driver not found');
  await prisma.user.delete({ where: { id: existing.userId } });
  res.json({ message: 'Driver deleted' });
});