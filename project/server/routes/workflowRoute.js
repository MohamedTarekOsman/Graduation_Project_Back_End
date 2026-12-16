const express = require('express');
const mongoose = require('mongoose');
const run = require('express-async-handler');
const { protect, allowedTo } = require('../controllers/authController');
const Tasks = require('../models/TasksModel');
const Reports = require('../models/EmployeeLastJobModel');
const Notes = require('../models/NoteModel');
const Wallet = require('../models/WalletModel');
const {performance} = require('node:perf_hooks');

const Attendance = mongoose.model('Attendance', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
  userName: { type: String, required: true },
  day: { type: String, required: true },
}, { timestamps: true }).index({ userId: 1, day: 1 }, { unique: true }));

const task = express.Router();
const report = express.Router();
const attendance = express.Router();
const note = express.Router();
for (const router of [task, report, attendance, note]) router.use(protect);
const management = allowedTo('admin', 'manager');
const workerScope = req => req.user.role === 'employee' ? {userId: req.user._id} : {};
const fields = (body, names) => Object.fromEntries(names.filter(n => body[n] !== undefined).map(n => [n, body[n]]));
const taskFields = ['code','department','subject','info','notes','registration_date'];
const noRecord = res => res.status(404).json({ error: 'Record not found' });
const unsent = 'لم ترسل';
const assigned = 'تم الإرسال';
const pending = 'في انتظار القبول او الرفض';
const accepted = 'تم القبول';
const rejected = 'مرفوض';
const normalizedTask = record => ({
  ...record, registration_date: record.registration_date || record.createdAt?.toISOString().slice(0,10),
  status: ({pending: record.userId ? assigned : unsent, accepted, rejected})[record.status] || record.status,
  sent: record.status === 'pending' && record.userId ? true : record.sent,
});
const assignedStatuses = [assigned, rejected, 'pending', 'rejected'];

task.get('/', run(async (req, res) => {
  res.json({data: (await Tasks.find(workerScope(req)).lean()).map(normalizedTask)});
}));
task.get('/dashboard/overview', run(async (req,res) => {
  const start = performance.now();
  const admin = req.user.role === 'admin';
  const [tasks,notes,userCount,wallet] = await Promise.all([
    Tasks.find(workerScope(req)).lean(),
    Notes.find({user_id:req.user._id}).lean(),
    admin ? mongoose.model('User').countDocuments() : null,
    admin ? Wallet.aggregate([{$group:{_id:null,total:{$sum:'$amount_received_from_customer'}}}]) : null,
  ]);
  res.append('Server-Timing', `dashboard_query;dur=${(performance.now()-start).toFixed(1)}`);
  res.json({data:{tasks:tasks.map(normalizedTask),notes,...(admin ? {userCount,walletTotal:wallet[0]?.total || 0} : {})}});
}));
task.post('/', management, run(async (req, res) => {
  const result = await Tasks.create(fields(req.body, taskFields));
  res.json({ data: result });
}));
task.get('/:key', run(async (req, res) => {
  const key = req.params.key;
  const id = mongoose.isValidObjectId(key) ? [{_id: key}] : [];
  const found = await Tasks.findOne({ ...workerScope(req), $or: [{code: key}, ...id] }).lean();
  if (!found) return noRecord(res);
  res.json({data: [normalizedTask(found)]});
}));
task.put('/:id', management, run(async (req, res) => {
  const changes = fields(req.body, [...taskFields, 'userId','sent','status','completed']);
  if (changes.userId) {
    const employee = await mongoose.model('User').exists({_id:changes.userId,role:'employee'});
    if (!employee) return res.status(400).json({error:'Choose an employee'});
  }
  const result = await Tasks.findByIdAndUpdate(req.params.id, {$set:changes}, {new:true,runValidators:true}).lean();
  if (!result) return noRecord(res);
  res.json({data:normalizedTask(result)});
}));
task.delete('/:id', management, run(async (req, res) => {
  if (!(await Tasks.findByIdAndDelete(req.params.id))) return noRecord(res);
  res.json({message:'Task deleted'});
}));

report.get('/', run(async (req, res) => res.json({data: await Reports.find(workerScope(req)).lean()})));
report.post('/', allowedTo('employee'), run(async (req, res) => {
  const text = typeof req.body.report === 'string' ? req.body.report.trim() : '';
  if (!text) return res.status(400).json({error:'Report text required'});
  const old = await Tasks.findOneAndUpdate({code:req.body.code, userId:req.user._id, status:{$in:assignedStatuses}}, {$set:{status:pending}}).lean();
  if (!old) return res.status(409).json({error:'No task awaiting your report'});
  try {
    const found = await Reports.findOne({code:old.code,userId:req.user._id}).select('_id').lean();
    const data = {...fields(old,taskFields), userId:req.user._id, status:assigned, sent:true, report:text};
    const submitted = found
      ? await Reports.findByIdAndUpdate(found._id, {$set:data}, {new:true,runValidators:true})
      : await Reports.create(data);
    res.json({data:submitted});
  } catch (err) {
    await Tasks.updateOne({_id:old._id,status:pending}, {$set:{status:old.status}});
    throw err;
  }
}));
report.put('/:id', management, run(async (req, res) => {
  const { status } = req.body;
  if (![accepted,rejected].includes(status)) return res.status(400).json({error:'Choose accept or reject'});
  const previous = await Reports.findOneAndUpdate({_id:req.params.id,status:assigned}, {$set:{status}}, {runValidators:true}).lean();
  if (!previous) return res.status(409).json({error:'No report awaiting review'});
  try {
    const updated = await Tasks.updateOne({code:previous.code,userId:previous.userId,status:pending}, {$set:{status}});
    if (!updated.matchedCount) {
      await Reports.updateOne({_id:previous._id,status}, {$set:{status:previous.status}});
      return noRecord(res);
    }
    res.json({data:{...previous,status}});
  } catch (error) {
    await Reports.updateOne({_id:previous._id,status}, {$set:{status:previous.status}});
    throw error;
  }
}));
report.delete('/:code', management, run(async (req, res) => {
  await Reports.deleteMany({code:req.params.code});
  res.json({message:'Report cleared'});
}));

const cairoDate = new Intl.DateTimeFormat('sv-SE',{ timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit' });
const publicAttendance = data => ({...data,userId:{_id:data.userId}});
attendance.get('/', run(async (req,res) => {
  const filter = req.user.role === 'admin' ? {} : {userId:req.user._id};
  const records = await Attendance.find(filter).lean();
  res.json({data:records.map(publicAttendance)});
}));
attendance.post('/', run(async (req,res) => {
  const key = {userId:req.user._id,day:cairoDate.format(new Date())};
  let record;
  try {
    record = await Attendance.findOneAndUpdate(key, {$setOnInsert:{...key,userName:req.user.username}}, {new:true,upsert:true,timestamps:false,setDefaultsOnInsert:false}).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    record = await Attendance.findOne(key).lean();
  }
  res.json({data:publicAttendance(record)});
}));

note.get('/', run(async (req,res) => res.json({data:await Notes.find({user_id:req.user._id}).lean()})));
note.post('/', run(async (req,res) => {
  const data = await Notes.create({...fields(req.body,['content','datetime','minutes_timer']),user_id:req.user._id});
  res.json({data});
}));
note.delete('/:id', run(async (req,res) => {
  if (!(await Notes.findOneAndDelete({_id:req.params.id,user_id:req.user._id}))) return noRecord(res);
  res.json({message:'Note deleted'});
}));

module.exports = {task,report,attendance,note};
