require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  console.log('Clearing existing data...');
  await prisma.emergencyAlert.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.busLocation.deleteMany();
  await prisma.trip.deleteMany();
  await prisma.student.deleteMany();
  await prisma.bus.deleteMany();
  await prisma.driver.deleteMany();
  await prisma.routeStop.deleteMany();
  await prisma.route.deleteMany();
  await prisma.stop.deleteMany();
  await prisma.user.deleteMany();

  const hash = (pw) => bcrypt.hash(pw, 10);

  // ---- Staff users ----
  await prisma.user.create({
    data: {
      name: 'System Admin',
      email: 'admin@college.edu',
      passwordHash: await hash('Admin@123'),
      role: 'ADMIN',
      phone: '9000000001',
    },
  });
  await prisma.user.create({
    data: {
      name: 'Transport Manager',
      email: 'manager@college.edu',
      passwordHash: await hash('Manager@123'),
      role: 'MANAGER',
      phone: '9000000002',
    },
  });

  // ---- Stops (approximate demo coordinates, edit freely) ----
  const stopData = [
    { name: 'Hazratganj', latitude: 26.85, longitude: 80.946 },
    { name: 'Charbagh', latitude: 26.831, longitude: 80.923 },
    { name: 'Alambagh', latitude: 26.81, longitude: 80.902 },
    { name: 'Aliganj', latitude: 26.89, longitude: 80.94 },
    { name: 'Mahanagar', latitude: 26.875, longitude: 80.955 },
    { name: 'Campus Main Gate', latitude: 26.77, longitude: 80.89, radiusM: 150 },
  ];
  const stops = {};
  for (const s of stopData) {
    stops[s.name] = await prisma.stop.create({ data: s });
  }

  // ---- Routes with ordered stops ----
  const routeA = await prisma.route.create({
    data: {
      name: 'Route A - City Centre to Campus',
      description: 'Hazratganj, Charbagh, Alambagh, then campus',
      routeStops: {
        create: [
          { stopId: stops['Hazratganj'].id, sequence: 1, scheduledOffsetMin: 0 },
          { stopId: stops['Charbagh'].id, sequence: 2, scheduledOffsetMin: 12 },
          { stopId: stops['Alambagh'].id, sequence: 3, scheduledOffsetMin: 25 },
          { stopId: stops['Campus Main Gate'].id, sequence: 4, scheduledOffsetMin: 40 },
        ],
      },
    },
  });
  const routeB = await prisma.route.create({
    data: {
      name: 'Route B - North Side to Campus',
      description: 'Aliganj, Mahanagar, Charbagh, then campus',
      routeStops: {
        create: [
          { stopId: stops['Aliganj'].id, sequence: 1, scheduledOffsetMin: 0 },
          { stopId: stops['Mahanagar'].id, sequence: 2, scheduledOffsetMin: 10 },
          { stopId: stops['Charbagh'].id, sequence: 3, scheduledOffsetMin: 24 },
          { stopId: stops['Campus Main Gate'].id, sequence: 4, scheduledOffsetMin: 40 },
        ],
      },
    },
  });

  // ---- Drivers and buses ----
  const driver1 = await prisma.user.create({
    data: {
      name: 'Ramesh Kumar',
      email: 'driver1@college.edu',
      passwordHash: await hash('Driver@123'),
      role: 'DRIVER',
      phone: '9000000011',
      driver: { create: { licenseNo: 'UP3220240001' } },
    },
    include: { driver: true },
  });
  const driver2 = await prisma.user.create({
    data: {
      name: 'Suresh Yadav',
      email: 'driver2@college.edu',
      passwordHash: await hash('Driver@123'),
      role: 'DRIVER',
      phone: '9000000012',
      driver: { create: { licenseNo: 'UP3220240002' } },
    },
    include: { driver: true },
  });

  const bus1 = await prisma.bus.create({
    data: {
      busNumber: 'BUS-01',
      registrationNo: 'UP32AB1001',
      capacity: 40,
      routeId: routeA.id,
      driverId: driver1.driver.id,
    },
  });
  const bus2 = await prisma.bus.create({
    data: {
      busNumber: 'BUS-02',
      registrationNo: 'UP32AB1002',
      capacity: 40,
      routeId: routeB.id,
      driverId: driver2.driver.id,
    },
  });

  // ---- Students ----
  const students = [
    { name: 'Aarav Sharma', email: 'student1@college.edu', enr: 'CS2201', bus: bus1, stop: 'Hazratganj' },
    { name: 'Priya Singh', email: 'student2@college.edu', enr: 'CS2202', bus: bus1, stop: 'Charbagh' },
    { name: 'Rohan Verma', email: 'student3@college.edu', enr: 'CS2203', bus: bus1, stop: 'Alambagh' },
    { name: 'Neha Gupta', email: 'student4@college.edu', enr: 'CS2204', bus: bus2, stop: 'Aliganj' },
    { name: 'Karan Mishra', email: 'student5@college.edu', enr: 'CS2205', bus: bus2, stop: 'Mahanagar' },
    { name: 'Isha Tiwari', email: 'student6@college.edu', enr: 'CS2206', bus: bus2, stop: 'Charbagh' },
  ];
  for (const s of students) {
    await prisma.user.create({
      data: {
        name: s.name,
        email: s.email,
        passwordHash: await hash('Student@123'),
        role: 'STUDENT',
        student: {
          create: {
            enrollmentNo: s.enr,
            department: 'Computer Science',
            year: 4,
            busId: s.bus.id,
            pickupStopId: stops[s.stop].id,
          },
        },
      },
    });
  }

  console.log('Seed complete.');
  console.log('Admin:    admin@college.edu    / Admin@123');
  console.log('Manager:  manager@college.edu  / Manager@123');
  console.log('Driver:   driver1@college.edu  / Driver@123  (BUS-01)');
  console.log('Driver:   driver2@college.edu  / Driver@123  (BUS-02)');
  console.log('Student:  student1@college.edu / Student@123 (BUS-01)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());