const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');

exports.list = asyncHandler(async (req, res) => {
  const stops = await prisma.stop.findMany({ orderBy: { name: 'asc' } });
  res.json({ stops });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, latitude, longitude, radiusM } = req.body;
  const stop = await prisma.stop.create({
    data: { name, latitude, longitude, radiusM: radiusM ?? 100 },
  });
  res.status(201).json({ stop });
});

exports.update = asyncHandler(async (req, res) => {
  const data = pick(req.body, ['name', 'latitude', 'longitude', 'radiusM']);
  const stop = await prisma.stop.update({ where: { id: Number(req.params.id) }, data });
  res.json({ stop });
});

exports.remove = asyncHandler(async (req, res) => {
  await prisma.stop.delete({ where: { id: Number(req.params.id) } });
  res.json({ message: 'Stop deleted' });
});