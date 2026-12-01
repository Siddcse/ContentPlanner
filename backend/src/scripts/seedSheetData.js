const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { Agency, User, Client } = require('../models');

const TEAM_MEMBERS = [
  { name: 'Swaroop', profession: 'Graphic Designer' },
  { name: 'Prithvi', profession: 'Graphic Designer & SMM' },
  { name: 'Mani', profession: 'Graphic Designer & Video Editor' },
  { name: 'Trisha', profession: 'Graphic Designer & Video Editor' },
  { name: 'Anustha', profession: 'Graphic Designer & Video Editor' },
  { name: 'Sneha', profession: 'Graphic Designer & SMM' },
  { name: 'Leena', profession: 'Graphic Designer & SMM' },
  { name: 'Anushka', profession: 'Graphic Designer & SMM' },
  { name: 'Sameer', profession: 'Graphic Designer & Video Editor' },
  { name: 'Anil', profession: 'Video Editor' },
  { name: 'Mridul', profession: 'Video Editor' },
  { name: 'Vaishali', profession: 'SMM / SME' },
];

const SHEET_CLIENTS = [
  { name: 'IAF Central Command', industry: 'Government', tg: '45 to 60', designer: 'Swaroop / Prithvi', videoEditor: 'Sameer', smmLead: 'Prithvi / Anushka / Leena' },
  { name: 'Prayag Clay (FB) (I) (Lin)', industry: 'Construction', tg: '10-6', designer: 'Mani', videoEditor: 'Mani', smmLead: 'Prithvi' },
  { name: 'Banaras Lit Fest', industry: 'Event', tg: '16 - 20', designer: 'Trisha', videoEditor: 'Mani', smmLead: 'Anushka / Prithvi' },
  { name: 'Aviral Ganga', industry: 'Hotel', tg: '10-6', designer: 'Mani', videoEditor: 'Anil', smmLead: 'Sneha' },
  { name: 'Trueso (FB) (I)', industry: 'Retail - Jewellery', tg: '8-4', designer: 'Mani', videoEditor: 'Mridul', smmLead: 'Anushka' },
  { name: 'Rye Wellness (FB) (I) (Lin)', industry: 'Wellness Clinic', tg: '8-8', designer: 'Mani', videoEditor: 'Mridul', smmLead: 'Leena' },
  { name: 'Anant Dental Care', industry: 'Medical', tg: '8-4', designer: 'Mani', videoEditor: 'Mani', smmLead: 'Vaishali' },
  { name: 'Dr. Alankar Tiwari', industry: 'Medical', tg: '8-4', designer: 'Mani', videoEditor: 'Mani', smmLead: 'Prithvi' },
  { name: 'Heritage Hospital (FB) (I) (Lin)', industry: 'Medical', tg: '12-18', designer: 'Anustha', videoEditor: 'Anil / Mridul', smmLead: 'Prithvi' },
  { name: 'TFC', industry: 'Wellness Event', tg: '', designer: 'Sneha', videoEditor: 'Mridul', smmLead: 'Sneha' },
  { name: 'NDS (FB) (I) (G)', industry: 'Retail - Jewellery', tg: '16', designer: 'Anustha', videoEditor: 'Anustha', smmLead: 'Vaishali' },
  { name: 'The Pinaki', industry: 'Hotel', tg: '9-3', designer: 'Anustha', videoEditor: 'Mani', smmLead: 'Anushka' },
  { name: 'Kambal Ghar (FB) (I)', industry: 'Retail - Clothing', tg: '20-10', designer: 'Anustha', videoEditor: 'Anil', smmLead: 'Vaishali' },
  { name: 'Kambal Ghar Prive', industry: 'Retail - Clothing', tg: '', designer: 'Leena', videoEditor: 'ADHOC CURRENTLY', smmLead: 'Leena' },
  { name: 'Hari Vilas', industry: 'Hotel', tg: '12-4', designer: 'Trisha', videoEditor: 'Outsourced', smmLead: 'Leena' },
  { name: 'Rohit Tex (FB) (I)', industry: 'Retail - Clothing', tg: '8', designer: 'Trisha', videoEditor: 'Mridul', smmLead: 'Sneha' },
  { name: 'Dr. Vipin Singh', industry: 'Medical', tg: '10-2', designer: 'Trisha', videoEditor: 'N/A', smmLead: 'Sneha' },
  { name: 'Sparsh Aromatics', industry: 'FMCG', tg: '10-2', designer: 'Trisha', videoEditor: 'Trisha', smmLead: 'Anushka' },
  { name: 'Pinnacle Inn Sarnath', industry: 'Hotel', tg: '12-6', designer: 'Trisha', videoEditor: 'Outsourced', smmLead: 'Vaishali' },
  { name: 'S.H Artificial Jewellers', industry: 'Jewellers', tg: '6-8', designer: 'Trisha', videoEditor: 'Outsourced', smmLead: 'Sneha' },
  { name: 'Green Mama', industry: 'Restaurant', tg: '6-6', designer: 'Anustha', videoEditor: 'Anil', smmLead: 'Anushka' },
  { name: 'Sugar Star INN', industry: 'Restaurant', tg: '6-6', designer: 'Anushka', videoEditor: 'Anil', smmLead: 'Anushka' },
  { name: 'Punjab Di Truck', industry: 'Restaurant', tg: '6-6', designer: 'Anushka', videoEditor: 'Anustha', smmLead: 'Anushka' },
  { name: 'Dr Unmesh_Robotics', industry: 'Medical', tg: '', designer: 'Swaroop / Prithvi', videoEditor: 'Anil', smmLead: 'Prithvi' },
  { name: 'HT Media_Events', industry: 'Campaign', tg: '', designer: 'Leena', videoEditor: 'Outsourced', smmLead: 'Leena' },
  { name: 'Varanasi Smart City LTD', industry: 'Government', tg: '', designer: 'Sameer', videoEditor: 'Sameer', smmLead: 'Prithvi' },
  { name: 'BPL_Bidwar Premier League', industry: 'Campaign', tg: '', designer: 'Leena / Swaroop / Prithvi', videoEditor: 'Outsourced', smmLead: 'Prithvi / Leena' },
  { name: 'APL_Alumni Premier League', industry: 'Campaign', tg: '', designer: 'Swaroop / Prithvi / Anushka', videoEditor: 'ADHOC CURRENTLY', smmLead: 'APR' },
  { name: 'Shivani Khemka', industry: 'Medical', tg: '', designer: '', videoEditor: 'Mridul / Outsourced', smmLead: 'Sneha' },
  { name: 'HelpMate', industry: 'Campaign', tg: '', designer: 'Swaroop / Prithvi', videoEditor: 'ADHOC CURRENTLY', smmLead: 'Sneha' },
  { name: 'KG Paper Ads', industry: 'Retail - Clothing', tg: '', designer: 'Anustha', videoEditor: '', smmLead: '' },
  { name: 'Trueso Paper Ads', industry: 'Retail - Jewellery', tg: '', designer: 'Mani', videoEditor: '', smmLead: '' },
];

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
}

async function run() {
  await connectDB();

  const agency = await Agency.findOne();
  if (!agency) {
    console.error('No agency found in database. Please create an agency first.');
    process.exit(1);
  }

  console.log(`Using agency: ${agency.name} (${agency._id})`);

  // 1. Upsert Team Members
  const memberMap = new Map();
  let membersCreated = 0;
  let membersUpdated = 0;

  for (const m of TEAM_MEMBERS) {
    const placeholderEmail = `${slugify(m.name)}@agency.local`;
    let user = await User.findOne({
      agencyId: agency._id,
      $or: [
        { name: new RegExp(`^${m.name}$`, 'i') },
        { email: placeholderEmail },
      ],
    });

    if (!user) {
      user = await User.create({
        name: m.name,
        email: placeholderEmail,
        password: 'Welcome@123',
        role: 'team_member',
        agencyId: agency._id,
        profession: m.profession,
        status: 'active',
      });
      membersCreated += 1;
    } else if (!user.profession) {
      user.profession = m.profession;
      await user.save();
      membersUpdated += 1;
    }

    memberMap.set(m.name.toLowerCase(), user._id);
  }

  console.log(`Team members -> created: ${membersCreated}, updated: ${membersUpdated}, total mapped: ${memberMap.size}`);

  // 2. Upsert Clients
  let clientsCreated = 0;
  let clientsUpdated = 0;

  for (const row of SHEET_CLIENTS) {
    const rawNames = [row.designer, row.videoEditor, row.smmLead]
      .join(' / ')
      .split(/[/,&]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const assignedIdsSet = new Set();
    for (const token of rawNames) {
      if (memberMap.has(token)) {
        assignedIdsSet.add(memberMap.get(token).toString());
      }
    }
    const assignedMembers = Array.from(assignedIdsSet).map(
      (id) => new mongoose.Types.ObjectId(id)
    );

    const clientEmail = `${slugify(row.name)}@client.local`;
    const escapedName = row.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    let client = await Client.findOne({
      agencyId: agency._id,
      $or: [
        { name: new RegExp(`^${escapedName}$`, 'i') },
        { companyName: new RegExp(`^${escapedName}$`, 'i') },
        { email: clientEmail },
      ],
    });

    if (!client) {
      await Client.create({
        agencyId: agency._id,
        name: row.name,
        companyName: row.name,
        email: clientEmail,
        industry: row.industry || 'General',
        tg: row.tg,
        designer: row.designer,
        videoEditor: row.videoEditor,
        smmLead: row.smmLead,
        assignedMembers,
        status: 'active',
      });
      clientsCreated += 1;
    } else {
      client.industry = row.industry || client.industry;
      client.tg = row.tg;
      client.designer = row.designer;
      client.videoEditor = row.videoEditor;
      client.smmLead = row.smmLead;
      const merged = new Set([
        ...(client.assignedMembers || []).map((id) => id.toString()),
        ...assignedMembers.map((id) => id.toString()),
      ]);
      client.assignedMembers = Array.from(merged).map(
        (id) => new mongoose.Types.ObjectId(id)
      );
      await client.save();
      clientsUpdated += 1;
    }
  }

  console.log(`Clients -> created: ${clientsCreated}, updated: ${clientsUpdated}`);
  await mongoose.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
