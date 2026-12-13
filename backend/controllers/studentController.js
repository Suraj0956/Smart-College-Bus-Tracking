const bcrypt = require('bcrypt');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');
const { validateStudentAssignment } = require('../services/assignmentService');

const studentInclude = {
  user: { select: { id: true, name: true, email: true, phone: true, isActive: true } },
  bus: { select: { id: true, busNumber: true } },
  pickupStop: true,
};

exports.list = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.busId) where.busId = Number(req.query.busId);
  const students = await prisma.student.findMany({
    where,
    include: studentInclude,
    orderBy: { enrollmentNo: 'asc' },
  });
  res.json({ students });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, email, password, phone, enrollmentNo, department, year } = req.body;
  const busId = req.body.busId ?? null;
  const pickupStopId = req.body.pickupStopId ?? null;
  await validateStudentAssignment({ busId, pickupStopId });

  const user = await prisma.user.create({
    data: {
      name,
      email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 10),
      role: 'STUDENT',
      phone: phone || null,
      student: {
        create: { enrollmentNo, department: department || null, year: year ?? null, busId, pickupStopId },
      },
    },
    include: { student: true },
  });
  const student = await prisma.student.findUnique({ where: { id: user.student.id }, include: studentInclude });
  res.status(201).json({ student });
});

exports.update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.student.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Student not found');

  const b = req.body;
  const finalBus = b.busId !== undefined ? b.busId : existing.busId;
  const finalStop = b.pickupStopId !== undefined ? b.pickupStopId : existing.pickupStopId;
  await validateStudentAssignment({ busId: finalBus, pickupStopId: finalStop, studentId: id });

  const userData = pick(b, ['name', 'phone', 'isActive']);
  if (b.password) userData.passwordHash = await bcrypt.hash(b.password, 10);

  const student = await prisma.student.update({
    where: { id },
    data: {
      ...pick(b, ['enrollmentNo', 'department', 'year', 'busId', 'pickupStopId']),
      ...(Object.keys(userData).length ? { user: { update: userData } } : {}),
    },
    include: studentInclude,
  });
  res.json({ student });
});

exports.remove = asyncHandler(async (req, res) => {
  const existing = await prisma.student.findUnique({ where: { id: Number(req.params.id) } });
  if (!existing) throw new ApiError(404, 'Student not found');
  await prisma.user.delete({ where: { id: existing.userId } });
  res.json({ message: 'Student deleted' });
});

// Student edits their own profile (not bus or stop assignment).
exports.updateMe = asyncHandler(async (req, res) => {
  const existing = await prisma.student.findUnique({ where: { userId: req.user.id } });
  if (!existing) throw new ApiError(404, 'Student profile not found');

  const userData = pick(req.body, ['name', 'phone']);
  const student = await prisma.student.update({
    where: { id: existing.id },
    data: {
      ...pick(req.body, ['department', 'year']),
      ...(Object.keys(userData).length ? { user: { update: userData } } : {}),
    },
    include: studentInclude,
  });
  res.json({ student });
});
// The logged-in student's bus, route, driver and pickup stop.
exports.myBus = asyncHandler(async (req, res) => {
  const s = await prisma.student.findUnique({
    where: { userId: req.user.id },
    include: {
      pickupStop: true,
      bus: {
        select: {
          id: true,
          busNumber: true,
          registrationNo: true,
          capacity: true,
          route: { select: { id: true, name: true } },
          driver: { select: { user: { select: { name: true, phone: true } } } },
        },
      },
    },
  });
  if (!s) throw new ApiError(404, 'Student profile not found');
  res.json({ bus: s.bus, pickupStop: s.pickupStop });
});