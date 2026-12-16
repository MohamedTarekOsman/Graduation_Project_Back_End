/**
 * Demo seed for the Employee Management System.
 * Run once against a fresh database:  node seed.js
 * Creates fictional people and records only. No real employee data.
 */
const path = require('path');
try {
  require('dotenv').config({ path: path.join(__dirname, 'config.env') });
} catch (e) {}

const mongoose = require('mongoose');
const User = require('./models/UserModel');
const Tasks = require('./models/TasksModel');
const EmployeeLog = require('./models/EmployeeLogModel');
const Note = require('./models/NoteModel');
const Agenda = require('./models/AgendaModel');
const Notification = require('./models/NotificationModel');
const Wallet = require('./models/WalletModel');
const PublicNotes = require('./models/PublicNotesModel');

const people = [
  { username: 'admin', password: 'Admin@1234', role: 'admin', first_name: 'Nour', last_name: 'Hassan', short_info: 'Operations admin', reviewed: true },
  { username: 'manager1', password: 'Manager@1234', role: 'manager', first_name: 'Karim', last_name: 'Fahmy', short_info: 'Sales manager', reviewed: true },
  { username: 'manager2', password: 'Manager@1234', role: 'manager', first_name: 'Salma', last_name: 'Adel', short_info: 'Support manager', reviewed: true },
  { username: 'employee1', password: 'Employee@1234', role: 'employee', first_name: 'Youssef', last_name: 'Ibrahim', short_info: 'Sales agent', reviewed: true },
  { username: 'employee2', password: 'Employee@1234', role: 'employee', first_name: 'Mariam', last_name: 'Tarek', short_info: 'Support agent', reviewed: true },
];

async function run() {
  if (!process.env.DB_URI) {
    console.error('DB_URI is not set');
    process.exit(1);
  }
  await mongoose.connect(process.env.DB_URI);
  console.log('connected to', mongoose.connection.host);

  const existing = await User.countDocuments();
  if (existing > 0 && process.env.FORCE !== '1') {
    console.log(`database already has ${existing} users, nothing to do (set FORCE=1 to reseed)`);
    await mongoose.disconnect();
    return;
  }

  await Promise.all([
    User.deleteMany({}), Tasks.deleteMany({}), EmployeeLog.deleteMany({}),
    Note.deleteMany({}), Agenda.deleteMany({}), Notification.deleteMany({}),
    Wallet.deleteMany({}), PublicNotes.deleteMany({}),
  ]);

  const users = [];
  for (const p of people) users.push(await User.create(p)); // create() so the password hook hashes
  const byName = Object.fromEntries(users.map((u) => [u.username, u]));
  console.log('users:', users.map((u) => u.username).join(', '));

  const day = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  };

  const tasks = [
    { code: 'T-1001', department: 'Sales', subject: 'Renew the Nasr City contract', info: 'Customer asked for a two-year term', status: 'accepted', sent: true, completed: 'false', userId: byName['employee1']._id },
    { code: 'T-1002', department: 'Sales', subject: 'Quarterly visit to the Maadi branch', info: 'Bring the updated price list', status: 'pending', userId: byName['employee1']._id },
    { code: 'T-1003', department: 'Support', subject: 'Close the open tickets from last week', notes: 'Four tickets left', status: 'accepted', sent: true, completed: 'true', userId: byName['employee2']._id },
    { code: 'T-1004', department: 'Support', subject: 'Update the returns policy page', status: 'pending', userId: byName['employee2']._id },
    { code: 'T-1005', department: 'Sales', subject: 'Prepare the monthly sales report', status: 'rejected', notes: 'Moved to next month', userId: byName['employee1']._id },
    { code: 'T-1006', department: 'Support', subject: 'Onboarding session for the new agent', status: 'accepted', sent: true, userId: byName['employee2']._id },
  ];
  await Tasks.insertMany(tasks);
  console.log('tasks:', tasks.length);

  const logs = [];
  for (let i = 0; i < 5; i++) {
    logs.push({ user_id: 4, day: day(i), mission_name: 'Client visit', mission_address: 'Nasr City, Cairo', transfers: 40, expenses: 25 });
    logs.push({ user_id: 5, day: day(i), mission_name: 'Support shift', mission_address: 'Head office', transfers: 0, expenses: 0 });
  }
  await EmployeeLog.insertMany(logs);
  console.log('employee logs:', logs.length);

  await Note.insertMany([
    { user_id: 4, content: 'Call the customer back about the renewal', datetime: day(0), minutes_timer: 30 },
    { user_id: 4, content: 'Send the signed contract to the admin', datetime: day(1), seen: true },
    { user_id: 5, content: 'Check the refund request from ticket 118', datetime: day(0) },
  ]);

  await Agenda.insertMany([
    { task_code: 'T-1001', task_date: new Date() },
    { task_code: 'T-1003', task_date: new Date(Date.now() + 86400000) },
    { task_code: 'T-1006', task_date: new Date(Date.now() + 2 * 86400000) },
  ]);

  await Notification.insertMany([
    { user_id: String(byName['employee1']._id), sender_name: 'Karim Fahmy', message: 'T-1001 was accepted', message_type: 'task', url: '/tasks' },
    { user_id: String(byName['employee2']._id), sender_name: 'Salma Adel', message: 'New task assigned: T-1004', message_type: 'task', url: '/tasks' },
  ]);

  await Wallet.insertMany([
    { code: 'W-2001', date: day(3), company_name: 'Delta Trading', subject: 'Cash collection', amount_received_from_customer: 1500, actual_expense: 120, remaining_balance: 1380, receiver: 'Youssef Ibrahim', status: 'closed' },
    { code: 'W-2002', date: day(1), company_name: 'Nile Logistics', subject: 'Fuel advance', amount_received_from_customer: 600, actual_expense: 80, remaining_balance: 520, receiver: 'Mariam Tarek', status: 'open' },
  ]);

  await PublicNotes.insertMany([
    { written_by: 'Karim Fahmy', content: 'Nasr City branch closes at 4pm on Thursday', datetime: day(2), note_type: 'general' },
    { written_by: 'Salma Adel', content: 'Returns policy updated, please re-read it', datetime: day(1), note_type: 'general' },
  ]);

  console.log('seeded demo data');
  await mongoose.disconnect();
}

run().catch((e) => {
  console.error('seed failed:', e.message);
  process.exit(1);
});
